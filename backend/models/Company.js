const mongoose = require("mongoose");

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      minlength: [2, "Company name must be at least 2 characters"],
      maxlength: [120, "Company name is too long"],
    },

    slug: {
      type: String,
      required: [true, "Company slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug must contain only lowercase letters, numbers and hyphens",
      ],
    },

    // Client request key makes admin company creation safe to retry.
    creationRequestId: {
      type: String,
      trim: true,
      maxlength: 100,
      select: false,
    },

    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description is too long"],
      default: "",
    },

    logoUrl: {
      type: String,
      trim: true,
      maxlength: [500, "Logo URL is too long"],
      default: "",
    },

    industry: {
      type: String,
      trim: true,
      maxlength: [120, "Industry is too long"],
      default: "",
    },

    website: {
      type: String,
      trim: true,
      maxlength: [500, "Website URL is too long"],
      default: "",
    },

    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [254, "Contact email is too long"],
      default: "",
      match: [/^$|^\S+@\S+\.\S+$/, "Please enter a valid contact email"],
    },

    contactPhone: {
      type: String,
      trim: true,
      maxlength: [50, "Contact phone is too long"],
      default: "",
    },

    brandVoice: {
      type: String,
      trim: true,
      maxlength: [1000, "Brand voice is too long"],
      default: "",
    },

    targetAudience: {
      type: String,
      trim: true,
      maxlength: [1000, "Target audience is too long"],
      default: "",
    },

    preferredLanguage: {
      type: String,
      trim: true,
      maxlength: [50, "Preferred language is too long"],
      default: "English",
    },

    contentPreferences: {
      type: String,
      trim: true,
      maxlength: [2000, "Content preferences are too long"],
      default: "",
    },

    brandGuidelines: {
      writingStyle: {
        type: String,
        trim: true,
        maxlength: [1000, "Writing style is too long"],
        default: "",
      },
      hashtagRules: {
        maxCount: {
          type: Number,
          min: 0,
          max: 30,
          default: 5,
        },
        requiredTags: [
          {
            type: String,
            trim: true,
            maxlength: 50,
          },
        ],
        bannedTags: [
          {
            type: String,
            trim: true,
            maxlength: 50,
          },
        ],
        styleNotes: {
          type: String,
          trim: true,
          maxlength: [500, "Hashtag style notes are too long"],
          default: "",
        },
      },
      platformGuidelines: {
        telegram: {
          type: String,
          trim: true,
          maxlength: [1000, "Telegram guidelines are too long"],
          default: "",
        },
        facebook: {
          type: String,
          trim: true,
          maxlength: [1000, "Facebook guidelines are too long"],
          default: "",
        },
        instagram: {
          type: String,
          trim: true,
          maxlength: [1000, "Instagram guidelines are too long"],
          default: "",
        },
        linkedin: {
          type: String,
          trim: true,
          maxlength: [1000, "LinkedIn guidelines are too long"],
          default: "",
        },
        youtube: {
          type: String,
          trim: true,
          maxlength: [1000, "YouTube guidelines are too long"],
          default: "",
        },
        tiktok: {
          type: String,
          trim: true,
          maxlength: [1000, "TikTok guidelines are too long"],
          default: "",
        },
        x: {
          type: String,
          trim: true,
          maxlength: [1000, "X guidelines are too long"],
          default: "",
        },
      },
      restrictedTopics: [
        {
          type: String,
          trim: true,
          maxlength: 100,
        },
      ],
      externalResearchPolicy: {
        type: String,
        enum: ["disabled", "on_request", "auto"],
        default: "on_request",
      },
      allowedExternalDomains: [
        {
          type: String,
          trim: true,
          lowercase: true,
          maxlength: 255,
        },
      ],
    },

    products: [
      {
        name: {
          type: String,
          required: [true, "Product or service name is required"],
          trim: true,
          maxlength: [120, "Name is too long"],
        },
        description: {
          type: String,
          trim: true,
          maxlength: [1000, "Description is too long"],
          default: "",
        },
        kind: {
          type: String,
          enum: ["product", "service"],
          default: "product",
        },
        link: {
          type: String,
          trim: true,
          maxlength: [500, "Link is too long"],
          default: "",
        },
        price: {
          type: String,
          trim: true,
          maxlength: [50, "Price is too long"],
          default: "",
        },
      },
    ],

    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
    },

    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },

    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    settings: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

companySchema.index({ ownerUserId: 1, createdAt: -1 });
companySchema.index(
  { creationRequestId: 1 },
  { unique: true, sparse: true }
);

module.exports = mongoose.model("Company", companySchema);

