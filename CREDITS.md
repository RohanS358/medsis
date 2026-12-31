# Credits and licences

Medsis's own code is under the MIT licence, in [LICENSE](LICENSE). These parts, which come with it, are not:

| Part | Where | Licence |
|---|---|---|
| **HFC Female voice** (Piper, `en_US-hfc_female-medium`), trained on the Hi-Fi-CAPTAIN corpus by NICT | `resources/voice` | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): **non-commercial use only**, with credit |
| Nemotron Speech Streaming (English, 0.6B) by NVIDIA, converted for sherpa-onnx | `resources/ear` | [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/), copy and notice in that folder |
| eSpeak NG pronunciation data | `resources/voice/espeak-ng-data` | GPL-3.0 |
| sherpa-onnx speech engine, which includes eSpeak NG code | `node_modules/sherpa-onnx-*` | Apache-2.0, with GPL-3.0 parts |
| Rethink Sans font | `src/renderer/src/fonts` | SIL Open Font License 1.1 |
| PP-OCRv5 mobile models (finding text, English, Devanagari) by PaddlePaddle, in the phone app | `resources/eye` (fetched by `npm run eye`) | Apache-2.0 |
| ONNX Runtime by Microsoft, in the phone app | from Maven | MIT |
| ZXing (QR codes) and CameraX by Google, in the phone app | from Maven | Apache-2.0 |
| electron-updater, in the laptop app | `node_modules/electron-updater` | MIT |
| qrcode-generator by Kazuhiko Arase, in the laptop app | `node_modules/qrcode-generator` | MIT |
| Mukta font by Ek Type | `resources/nepali` | SIL Open Font License 1.1 |
| Click sound, `denielcz-immersivecontrol-button-click-sound-463065.mp3` by denielcz | `click_sound.mp3` in `src/renderer/src/sounds` and `phone/app/src/main/res/raw` | The file is named the way Pixabay names its downloads. **To be confirmed there** before the repository or an app is made public |
| GSAP, SplitText and Draggable by Webflow, on the web page | `site/lib` | [GSAP standard licence](https://gsap.com/standard-license), free to use |
| Motion (from the makers of Framer Motion), on the web page | `site/lib` | MIT |
| Apple, Linux and Android logos from Simple Icons, on the web page | `site/index.html` | CC0-1.0; the marks belong to their owners |
| Four sounds: notification, pop-up, medicine alert, all done | `src/renderer/src/sounds`, and the same files in `phone/app/src/main/res/raw` | **Origin and licence not yet written down.** To be settled before the repository or an app is made public |

So the packaged app as a whole may not be sold. Before any commercial use, replace the voice (for example with Piper's `en_GB-cori-medium`, whose recordings are public domain) and get advice on the GPL parts.

The AI comes with the app, in `resources/ai` (fetched by `npm run ai`): the Ollama engine, which includes llama.cpp (both MIT), and the model Qwen3.5 2B by Alibaba Cloud. The model's licence is the text file beside it in `resources/ai/models/blobs`.
