import { DOCUMENT_ID } from '../../core/config/resources';
import { createRunId } from '../../core/email/history';
import { log } from '../../core/logging/log';
import { formatISODate, getTargetSunday } from '../../core/scheduling/target-sunday';
import { buildDeadlineContext } from '../../core/email/reminder-template';
import { getServicesForWeek } from './document-reader';
import { validateSections, sendMissingServiceEmail, sendValidationEmails } from './validator';
import type { ValidationResult } from './types';

export async function getPwStatus(targetSunday = getTargetSunday()) {
  const weekServices = await getServicesForWeek(DOCUMENT_ID, targetSunday);

  return {
    targetSunday: formatISODate(targetSunday),
    services: weekServices,
  };
}

export async function runValidation(
  trigger: 'scheduled' | 'manual' = 'manual'
): Promise<ValidationResult> {
  const targetSunday = getTargetSunday();
  const targetDateStr = formatISODate(targetSunday);
  const deadline = buildDeadlineContext(targetSunday);
  const runId = createRunId();

  log(`Starting P&W validation for week of Sunday ${targetDateStr} (trigger: ${trigger})`, 'pw');

  const result: ValidationResult = {
    id: runId,
    targetSunday: targetDateStr,
    ranAt: new Date().toISOString(),
    trigger,
    services: [],
    emailsSent: [],
  };

  try {
    const weekServices = await getServicesForWeek(DOCUMENT_ID, targetSunday);

    if (weekServices.length === 0) {
      // A missing heading always means it has not been written yet — a service
      // is never skipped, so this is never the document correctly saying that
      // nothing is on. That makes the alert unconditional. Staying quiet is the
      // worst option here: the window is open, the deadline is approaching, and
      // no leader will ever be reminded, because with no heading there are no
      // sections to hang a reminder on.
      result.error = `No service sections found in the document for the week of Sunday ${targetDateStr}`;
      log(result.error, 'pw');
      result.emailsSent = await sendMissingServiceEmail({
        runId,
        trigger,
        targetSunday: targetDateStr,
        deadline,
      });
      return result;
    }

    const allEmailsSent: ValidationResult['emailsSent'] = [];

    for (const weekData of weekServices) {
      const sections = validateSections(weekData);
      const complete = sections.filter((section) => section.status === 'complete').length;
      const total = sections.length;

      let serviceEmails: ValidationResult['emailsSent'] = [];

      if (complete === total && total > 0 && trigger === 'scheduled') {
        log(`All ${total} sections complete for ${weekData.serviceDate} - skipping emails`, 'pw');
      } else {
        serviceEmails = await sendValidationEmails(sections, weekData, {
          runId,
          trigger,
          targetSunday: result.targetSunday,
          deadline,
        });
        allEmailsSent.push(...serviceEmails);
      }

      result.services.push({
        serviceDate: weekData.serviceDate,
        rawHeader: weekData.rawHeader,
        sections,
        emailsSent: serviceEmails,
      });

      log(`Validated ${weekData.serviceDate}: ${complete}/${total} sections ready`, 'pw');
    }

    result.emailsSent = allEmailsSent;
  } catch (err: any) {
    result.error = err.message || 'Unknown error during Shekinah Praise validation';
    log(`P&W validation failed: ${result.error}`, 'pw');
  }

  return result;
}
