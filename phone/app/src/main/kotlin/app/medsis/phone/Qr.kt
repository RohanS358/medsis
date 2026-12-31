package app.medsis.phone

import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.EncodeHintType
import com.google.zxing.LuminanceSource
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.BitMatrix
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel

/** An invitation as a link, for its QR code: any scanner on a phone offers to open Medsis with it. The code itself is all there is, and it goes to no website. */
fun inviteLink(code: String) = "medsis://join/$code"
/** Squares, dark or not, with the white edge that scanners need. */
fun qr(text: String): BitMatrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M, EncodeHintType.MARGIN to 4))
/** What a QR code in this picture says, or null. `light`: how bright each point is, as cameras give it, `stride` for each row. */
fun readQr(light: ByteArray, stride: Int, w: Int, h: Int): String? {
    val s: LuminanceSource = PlanarYUVLuminanceSource(light, stride, h, 0, 0, w, h, false)
    for (x in listOf(s, s.invert())) try { return QRCodeReader().decode(BinaryBitmap(HybridBinarizer(x)), mapOf(DecodeHintType.TRY_HARDER to true)).text } catch (_: ReaderException) {}
    return null
}
