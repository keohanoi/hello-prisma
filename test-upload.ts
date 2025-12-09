#!/usr/bin/env bun

/**
 * Test script to upload a video to the backend
 * Usage: bun test-upload.ts
 */

const API_URL = "http://localhost:3000";

async function testVideoUpload() {
  console.log("🚀 Starting video upload test...\n");

  // Step 1: Register a test user
  console.log("1️⃣  Registering test user...");
  const registerResponse = await fetch(`${API_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "test@example.com",
      password: "testpassword123",
      name: "Test User",
    }),
  });

  if (!registerResponse.ok) {
    // User might already exist, try logging in
    console.log("   User exists, logging in instead...");
    const loginResponse = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "test@example.com",
        password: "testpassword123",
      }),
    });

    if (!loginResponse.ok) {
      console.error("❌ Login failed:", await loginResponse.text());
      process.exit(1);
    }

    var { token, user } = await loginResponse.json();
    console.log(`   ✅ Logged in as ${user.email}`);
  } else {
    var { token, user } = await registerResponse.json();
    console.log(`   ✅ Registered as ${user.email}`);
  }

  console.log(`   Token: ${token.substring(0, 20)}...\n`);

  // Step 2: Prepare video file
  console.log("2️⃣  Loading video file...");
  const videoPath = "./videos/If You Eat Meat You Should Know This.mp4";

  try {
    const videoFile = Bun.file(videoPath);
    const exists = await videoFile.exists();

    if (!exists) {
      console.error(`❌ Video file not found at: ${videoPath}`);
      console.log("\nPlease ensure the video file exists at:");
      console.log(`   ${process.cwd()}/${videoPath}`);
      process.exit(1);
    }

    const fileSize = videoFile.size;
    const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(2);
    console.log(`   ✅ Found video: ${fileSizeMB}MB\n`);

    // Step 3: Upload video
    console.log("3️⃣  Uploading video...");

    const formData = new FormData();
    formData.append("video", videoFile);
    formData.append("title", "If You Eat Meat You Should Know This");
    formData.append(
      "description",
      "Educational video about meat consumption - uploaded via test script"
    );
    formData.append("visibility", "PUBLIC");
    formData.append("tags", "educational,health,food");

    const uploadResponse = await fetch(`${API_URL}/api/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    if (!uploadResponse.ok) {
      const error = await uploadResponse.text();
      console.error("❌ Upload failed:", error);
      process.exit(1);
    }

    const video = await uploadResponse.json();
    console.log(`   ✅ Upload successful!`);
    console.log(`   Video ID: ${video.id}`);
    console.log(`   Status: ${video.processingStatus}`);
    console.log(`   Storage: ${video.storageProvider}\n`);

    // Step 4: Monitor processing status
    console.log("4️⃣  Monitoring processing status...");
    console.log("   (This may take a while for thumbnails and transcoding)\n");

    let processingComplete = false;
    let lastStatus = "";

    while (!processingComplete) {
      await new Promise((resolve) => setTimeout(resolve, 3000)); // Check every 3 seconds

      const statusResponse = await fetch(
        `${API_URL}/api/videos/${video.id}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!statusResponse.ok) {
        console.error("   ⚠️  Failed to check status");
        break;
      }

      const videoStatus = await statusResponse.json();
      const currentStatus = videoStatus.processingStatus;

      if (currentStatus !== lastStatus) {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`   [${timestamp}] Status: ${currentStatus}`);
        lastStatus = currentStatus;

        // Show job details
        if (videoStatus.processingJobs) {
          const jobs = videoStatus.processingJobs;
          const completed = jobs.filter((j: any) => j.status === "COMPLETED")
            .length;
          const total = jobs.length;
          console.log(`   Jobs completed: ${completed}/${total}`);
        }
      }

      if (
        currentStatus === "COMPLETED" ||
        currentStatus === "FAILED"
      ) {
        processingComplete = true;

        if (currentStatus === "COMPLETED") {
          console.log(`\n   ✅ Processing complete!`);

          // Show thumbnails
          if (videoStatus.thumbnails && videoStatus.thumbnails.length > 0) {
            console.log(
              `   Thumbnails generated: ${videoStatus.thumbnails.length}`
            );
          }

          // Show variants
          if (videoStatus.variants && videoStatus.variants.length > 0) {
            console.log(
              `   Quality variants: ${videoStatus.variants.map((v: any) => v.quality).join(", ")}`
            );
          }

          // Show metadata
          if (videoStatus.durationSeconds) {
            console.log(
              `   Duration: ${Math.floor(videoStatus.durationSeconds / 60)}m ${Math.floor(videoStatus.durationSeconds % 60)}s`
            );
            console.log(
              `   Resolution: ${videoStatus.width}x${videoStatus.height}`
            );
          }
        } else {
          console.log(`\n   ❌ Processing failed!`);
          if (videoStatus.processingError) {
            console.log(`   Error: ${videoStatus.processingError}`);
          }
        }
      }
    }

    // Step 5: Test streaming
    console.log("\n5️⃣  Testing video streaming...");
    const streamUrl = `${API_URL}/api/stream/${video.id}`;
    console.log(`   Stream URL: ${streamUrl}`);

    const streamResponse = await fetch(streamUrl, {
      method: "HEAD", // Just check if it's accessible
    });

    if (streamResponse.ok) {
      console.log(`   ✅ Video is streamable!`);
      console.log(
        `   Content-Type: ${streamResponse.headers.get("Content-Type")}`
      );
      console.log(
        `   Accept-Ranges: ${streamResponse.headers.get("Accept-Ranges")}`
      );
    } else {
      console.log(`   ⚠️  Streaming check failed`);
    }

    // Summary
    console.log("\n📊 Test Summary");
    console.log("─".repeat(50));
    console.log(`User: ${user.email}`);
    console.log(`Video ID: ${video.id}`);
    console.log(`Title: ${video.title}`);
    console.log(`Status: ${lastStatus}`);
    console.log(`Stream: ${streamUrl}`);
    console.log("\n✨ Test completed successfully!");
    console.log("\nYou can now:");
    console.log(`1. View video: http://localhost:3000/api/videos/${video.id}`);
    console.log(`2. Stream video: ${streamUrl}`);
    console.log(`3. Search: http://localhost:3000/api/search?q=meat`);
  } catch (error) {
    console.error("\n❌ Error:", error);
    process.exit(1);
  }
}

// Run the test
console.log("═".repeat(60));
console.log("  VIDEO UPLOAD TEST SCRIPT");
console.log("═".repeat(60));
console.log();

testVideoUpload().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
