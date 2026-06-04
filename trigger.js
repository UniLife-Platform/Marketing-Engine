const { sendBlast } = require('./mailerEngine');

// Grab the campaign name from the terminal command
const campaignName = process.argv[2];

if (!campaignName) {
  console.error("❌ Please provide a campaign name (e.g., node trigger.js newMonth)");
  process.exit(1);
}

try {
  // Dynamically load the correct campaign file based on the command
  const { subject, html, attachments } = require(`./campaigns/${campaignName}`);
  
  console.log(`📣 Loaded campaign: ${campaignName}`);
  
  // Fire the blast
  sendBlast(subject, html, attachments || []);
} catch (error) {
  console.error(`❌ Could not find campaign file: campaigns/${campaignName}.js`);
}