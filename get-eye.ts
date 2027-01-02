/** Fetches what the phone app is built with: the small AI that reads photos of papers, into resources/eye (where the print is, English letters, Nepali letters),
 *  and the engine for its voice, into phone/app/libs: the same version as the laptop's sherpa-onnx-node.
 *  Too big to keep with the code. Run once, while online, before building the phone app: npm run eye */
import { join } from 'node:path'
import { get } from './get.ts'

const FROM = 'https://huggingface.co/PaddlePaddle/', to = join(import.meta.dirname, 'resources', 'eye')
const MODELS = [
  ['find', 'PP-OCRv5_mobile_det_onnx/resolve/e6f4fa85f00e168c862bc462aebca69eef9b3d3d', 'a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d', ''],
  ['english', 'en_PP-OCRv5_mobile_rec_onnx/resolve/3fafbc3b5dcf93dd72add9f48368be8a3a2cd33b', 'b5f833dfc5d0eb71da397b4efa06ebeee9b431b690a47d6af40d77d8eabc557f', '27e91d0582f40168aa218303c76e184bc78fa7a5d105aad0cfbad8458b441067'],
  ['nepali', 'devanagari_PP-OCRv5_mobile_rec_onnx/resolve/251aec19e36739540d35e2cc943f6aa7503b98e5', 'cb789212ce96c69d3e74728ae4309d179281d68cb3945d0616b67cafab41c986', '9bd172dd26440c8ce94d1cde5d5baea6aefdc7cf3c5c8492e0beedef656d4e54'],
]
for (const [name, where, model, letters] of MODELS) {
  await get(`${FROM}${where}/inference.onnx`, join(to, name + '.onnx'), model)
  if (letters) await get(`${FROM}${where}/inference.yml`, join(to, name + '.yml'), letters)
}
await get('https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.13.8/sherpa-onnx-static-link-onnxruntime-1.13.8.aar', join(import.meta.dirname, 'phone', 'app', 'libs', 'voice-engine.aar'), 'b22c3fc1b6a45666d28892bb2f7694beeb77a8362d7ebd77c1a5431ec9435471')
