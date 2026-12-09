/** Build-time QR codes (SVG, no script on the page) for printable sheets. */
import QRCode from "qrcode";
export const qrSvg = (url: string): Promise<string> =>
  QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#102229", light: "#ffffff" } });
