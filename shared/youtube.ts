export type YoutubeChannel = { channel: string | null; csrf: string };

export type YoutubeProposal = {
  proposalId: string;
  channel: string;
  title: string;
  description: string;
  reason: string;
};

export type YoutubeSettings = {
  privacyStatus: 'private' | 'unlisted' | 'public';
  madeForKids: boolean;
  containsSyntheticMedia: boolean;
};

export type YoutubeResult = { videoId: string; url: string };
