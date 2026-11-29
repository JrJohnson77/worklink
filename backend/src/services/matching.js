const { getWorkers } = require("./workers");

function scoreWorker(worker, job, needsLicence) {
  let score = 0;
  const reasons = [];

  const sameTrade = worker.categoryId === job.category_id;
  if (sameTrade) {
    score += 50;
    reasons.push("Same trade");
  }

  if (needsLicence && sameTrade && worker.verification.licensed) {
    score += 20;
    reasons.push("Licensed");
  }

  if (worker.location && job.location) {
    if (worker.location.toLowerCase() === job.location.toLowerCase()) {
      score += 10;
      reasons.push("Nearby");
    }
  }

  score += worker.trustScore * 0.3;

  if (worker.rating) {
    score += worker.rating * 2;
  }

  if (!worker.isAvailable) {
    score -= 30;
  }

  if (job.budget && worker.hourlyRate) {
    const fourHourCost = worker.hourlyRate * 4;
    if (fourHourCost > job.budget * 1.5) {
      score -= 5;
    }
  }

  return { score: Math.round(score * 10) / 10, reasons: reasons };
}

async function matchWorkersForJob(job, needsLicence, limit = 5) {
  const workers = await getWorkers();

  for (const worker of workers) {
    worker.match = scoreWorker(worker, job, needsLicence);
  }

  workers.sort((a, b) => b.match.score - a.match.score);
  return workers.slice(0, limit);
}

module.exports = { matchWorkersForJob, scoreWorker };
