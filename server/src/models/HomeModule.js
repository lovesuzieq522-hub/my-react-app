import mongoose from "mongoose";

const homeModuleSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    projectName: {
      type: String,
      required: true,
      trim: true
    },
    icon: {
      type: String,
      required: true,
      default: "apps-outline"
    },
    color: {
      type: String,
      required: true,
      default: "#2563eb"
    }
  },
  {
    timestamps: true
  }
);

export const HomeModule = mongoose.model("HomeModule", homeModuleSchema);

