const { sendBlast } = require('./mailerEngine');

const campaignName = process.argv[2] ? process.argv[2].trim() : null;

if (!campaignName) {
  console.error("❌ Operational error: Pass target campaign name (e.g. node trigger.js examPrep)");
  process.exit(1);
}

try {
  // Added 'text' to the destructuring
  const { subject, html, text, attachments } = require(`./campaigns/${campaignName}`);
  console.log(`📡 Instantiating Campaign Object: [${campaignName}]`);
  
  // Passing 'text' to the engine, with a fallback just in case
  sendBlast(subject, html, text || '', attachments || []);
} catch (error) {
  console.error(`❌ Critical error loading campaign source file at [campaigns/${campaignName}.js]:`, error.message);
  process.exit(1);
}