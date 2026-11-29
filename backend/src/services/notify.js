function notify(to, message) {
  if (!to) return;
  console.log(`[notify] -> ${to}: ${message}`);
}

module.exports = { notify };
