export type TileData = {
  id: string;
  uri: string;
  tileIndex: number;
  positionCm: number;
  timestamp: number; // ms position in video
};

export type RootStackParamList = {
  Scanner: undefined;
  TilePreview: {
    tiles: TileData[];
    inspectionId: string;
    videoDuration: number;
  };
  UploadStatus: {
    tiles: TileData[];
    inspectionId: string;
  };
};