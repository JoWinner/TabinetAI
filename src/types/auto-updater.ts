export interface UpdateInfo {
    version: string;
    releaseNotes?: string;
    releaseDate?: string;
    files: Array<{
      url: string;
      sha512: string;
      size: number;
    }>;
    path: string;
    sha512: string;
  }
