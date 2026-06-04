const cron = require('node-cron');
// Assuming you export your sendLaunchEmails function from your main file
// or you can just paste the function directly into this file.
const { sendLaunchEmails } = require('./sendEmails'); 

console.log("⏰ UniLife Email Scheduler is running...");

// ==========================================
// 1. THE "NEW MONTH" CRON JOB
// ==========================================
// This cron expression means: "At 08:00 AM, on day 1 of the month, every month"
cron.schedule('0 8 1 * *', async () => {
  console.log("🗓️ It's the 1st of the month! Triggering New Month emails...");
  
  // You would update your HTML/Subject inside the function before it runs
  await sendLaunchEmails(); 
}, {
  scheduled: true,
  timezone: "Africa/Lagos" // Important: Ensures it runs at 8 AM Nigerian Time
});

// ==========================================
// 2. SPECIFIC HOLIDAY/EVENT CRON JOB (Example: Christmas)
// ==========================================
// This expression means: "At 09:00 AM, on the 25th of December"
cron.schedule('0 9 25 12 *', async () => {
  console.log("🎄 Merry Christmas! Triggering holiday emails...");
  
  // Call your email function here
  await sendLaunchEmails();
}, {
  scheduled: true,
  timezone: "Africa/Lagos"
});