const { sendBlast } = require('./mailerEngine');

const campaignName = process.argv[2];
const campaignName = process.argv[2] ? process.argv[2].trim() : null;

if (!campaignName) {
  console.error("❌ Operational error: Pass target campaign name (e.g. node trigger.js examPrep)");
  process.exit(1);
}

try {
  const { subject, html, attachments } = require(`./campaigns/${campaignName}`);
  console.log(`📡 Instantiating Campaign Object: [${campaignName}]`);
  sendBlast(subject, html, attachments || []);
} catch (error) {
  console.error(`❌ Critical error loading campaign source file at [campaigns/${campaignName}.js]:`, error.message);
  process.exit(1);
}