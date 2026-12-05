import { DisplaySettings } from "./DisplaySettings.jsx";
import { RecitationSettings } from "./RecitationSettings.jsx";
import { TextSettings } from "./TextSettings.jsx";

export function ReaderSettings(props) {
  return (
    <div className="control-settings">
      <TextSettings {...props} />
      <RecitationSettings {...props} />
      <DisplaySettings {...props} />
    </div>
  );
}
