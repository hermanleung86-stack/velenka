declare module "qrcode" {
  const QRCode: {
    toCanvas(
      canvas: HTMLCanvasElement,
      text: string,
      options?: { margin?: number; width?: number; color?: { dark?: string; light?: string } },
    ): Promise<void>;
  };
  export default QRCode;
}
