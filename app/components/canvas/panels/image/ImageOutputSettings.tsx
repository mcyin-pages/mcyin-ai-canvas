import {
  IMAGE_RATIOS,
  IMAGE_SIZES,
  type ImageRatio,
  type ImageSize,
} from "../../../../lib/constants";
import { RatioPicker, SegmentedChoice } from "../ChoiceControls";

/** Output ratio and resolution controls for image nodes. */
export function ImageOutputSettings({
  id,
  ratio,
  size,
  outputSize,
  onRatioChange,
  onSizeChange,
}: {
  id: string;
  ratio: ImageRatio;
  size: ImageSize;
  outputSize: string;
  onRatioChange: (ratio: ImageRatio) => void;
  onSizeChange: (size: ImageSize) => void;
}) {
  return (
    <div className="space-y-2.5">
      <RatioPicker
        value={ratio}
        options={IMAGE_RATIOS}
        onChange={onRatioChange}
        ariaLabel="图片宽高比"
        testId={`image-ratio-${id}`}
      />
      <SegmentedChoice
        label="分辨率"
        headerRight={
          <span
            className="font-mono text-[10px] text-sand-500"
            title="该档位与比例对应的输出像素"
          >
            {outputSize}
          </span>
        }
        value={size}
        options={IMAGE_SIZES}
        onChange={onSizeChange}
        ariaLabel="图片分辨率档位"
        testId={`image-size-${id}`}
      />
    </div>
  );
}
