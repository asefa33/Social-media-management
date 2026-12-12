
const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error("MongoDB connection failed:");
    console.error("Message:", error.message);
    console.error("Error name:", error.name);
    console.error("Error code:", error.code || "N/A");

    if (error.cause) {
      console.error("Cause:", error.cause.message || error.cause);
    }

    if (error.reason) {
      console.error("Topology error:", error.reason);
    }

    process.exit(1);
  }
};

module.exports = connectDB;
