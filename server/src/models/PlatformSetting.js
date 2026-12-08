import { BOTH, makeSchema, mixed, model, optRef, str } from "./_schema.js";

/** Administrator-managed settings by key: "commission" (basis, recognition) and "featured" (price, duration). */
const schema = makeSchema(
  {
    key: str(),
    value: mixed(),
    updatedById: optRef("User"),
  },
  { collection: "platform_setting", timestamps: BOTH },
);
schema.index({ key: 1 }, { unique: true });

export const PlatformSetting = model("PlatformSetting", schema);
export default PlatformSetting;
