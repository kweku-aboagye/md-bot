export interface HghPlaylistSong {
  videoId: string;
  title: string;
  url: string;
}

export interface HghGapResult {
  totalPlaylistSongs: number;
  ministeredTitles: string[];
  unministeredSongs: HghPlaylistSong[];
  /** Never-ministered playlist songs the MD opted out of; hidden from the list and email. */
  optedOutSongs: HghPlaylistSong[];
  suggestedNext: HghPlaylistSong | null;
  ranAt: string;
}
