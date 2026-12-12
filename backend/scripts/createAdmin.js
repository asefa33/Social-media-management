const readline = require("readline");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const ask = (rl, question) =>
  new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer.trim()));
  });

const run = async () => {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const name = await ask(rl, "Admin name: ");
    const email = await ask(rl, "Admin email: ");
    const password = await ask(rl, "Admin password (min 8 chars): ");
    const confirmPassword = await ask(rl, "Confirm admin password: ");

    if (!name || !email || !password) {
      throw new Error("Name, email and password are required.");
    }

    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }

    if (password !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }

    await connectDB();

    const normalizedEmail = email.toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });

    if (existingUser) {
      if (existingUser.role === "admin") {
        console.log(`User ${normalizedEmail} is already an admin.`);
      } else {
        existingUser.role = "admin";
        await existingUser.save();
        console.log(`User ${normalizedEmail} promoted to admin.`);
      }
    } else {
      await User.create({
        name,
        email: normalizedEmail,
        password,
        role: "admin",
      });
      console.log(`Admin user created: ${normalizedEmail}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  }
};

run();
