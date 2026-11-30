export {
  predefinedSegments,
  recordingKey,
} from "../src/lib/predefined-material";
export { decodeWav } from "../src/lib/wav";
export { decodeSynthesisResult } from "../src/lib/speech-result";
export { encodeWav } from "../src/lib/prepared-audio";
import { library } from "../src/lib/library";
import { validateEditorialSelection } from "../src/lib/editorial-policy";
validateEditorialSelection(library);
export { library, validateEditorialSelection };
