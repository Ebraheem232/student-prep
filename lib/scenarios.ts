export interface Scenario {
  id: string;
  title: string;
  situation: string;
}

/** Target roles that have a scenario bank. */
export const SCENARIO_ROLES = [
  "Software Developer",
  "AI/ML Engineer",
  "Data Analyst",
  "Cybersecurity Analyst",
] as const;

export type ScenarioRole = (typeof SCENARIO_ROLES)[number];

interface RoleScenario extends Scenario {
  role: ScenarioRole;
}

/**
 * Bank of realistic workplace scenarios per target role. The coach shows 5 at
 * random; the scoring API only ever needs id -> scenario lookup.
 */
const BANK: RoleScenario[] = [
  // ---------- shared: every intern faces these ----------
  {
    id: "late-deliverable",
    role: "Software Developer",
    title: "Late deliverable email",
    situation:
      "You promised your internship manager a report by Friday. It's Thursday evening and you realise you'll miss the deadline by two days. Write the message you'd send them now.",
  },
  {
    id: "sd-standup-blocked",
    role: "Software Developer",
    title: "You're blocked in standup",
    situation:
      "Daily standup tomorrow. A ticket you picked up two days ago is stuck: the API you need isn't documented and your attempts keep failing. Write what you'll say in your 60-second update.",
  },
  {
    id: "sd-code-review-pushback",
    role: "Software Developer",
    title: "Code review pushback",
    situation:
      "A senior developer left review comments asking you to restructure a function you're proud of. You think your version is simpler. Write your reply to the review comments.",
  },
  {
    id: "sd-ask-senior-for-help",
    role: "Software Developer",
    title: "Asking a senior for help",
    situation:
      "You've been debugging a production bug alone for 6 hours with no progress. A senior engineer on your team is free right now. Write the message you'd send them asking for help.",
  },
  {
    id: "sd-vague-task",
    role: "Software Developer",
    title: "Handling a vague task",
    situation:
      "Your manager assigned you a ticket that just says: 'Improve the search page.' No acceptance criteria, no design. Write the message you'd send to clarify what to build.",
  },
  {
    id: "sd-deploy-went-wrong",
    role: "Software Developer",
    title: "Your deploy went wrong",
    situation:
      "You deployed a small change and the checkout page started failing for some users. You've rolled it back. Write the message to your team channel explaining what happened.",
  },
  {
    id: "sd-explain-delay-client",
    role: "Software Developer",
    title: "Explaining a delay to a client",
    situation:
      "Your team promised a client a feature demo this Friday. An unexpected dependency means you'll only be ready next Tuesday. Your manager asks you to draft the update email to the client.",
  },
  {
    id: "decline-extra-work",
    role: "Software Developer",
    title: "Politely declining extra work",
    situation:
      "A teammate asks you to take on another task this week, but you're already at capacity with your own deadlines. Write your reply declining the request while keeping the relationship positive.",
  },
  {
    id: "ask-for-feedback",
    role: "Software Developer",
    title: "Asking for feedback",
    situation:
      "You just finished your first two weeks at a part-time job. Write a short message to your supervisor asking for feedback on your performance so far.",
  },
  {
    id: "teammate-disagreement",
    role: "Software Developer",
    title: "Disagreement with a teammate",
    situation:
      "Your project teammate wants to build the feature one way; you believe another approach is better and have reasons. Write the message you'd send to work through the disagreement.",
  },
  {
    id: "tell-me-about-yourself",
    role: "Software Developer",
    title: "Tell me about yourself",
    situation:
      "An interviewer opens with: 'Tell me about yourself.' You're a second-year student with one internship and some coursework projects. Write your answer (60-120 words).",
  },
  {
    id: "sd-intern-stipend",
    role: "Software Developer",
    title: "Intern stipend question",
    situation:
      "You've been offered a 6-month internship. The offer email mentions an allowance but no amount, and you've heard interns at similar companies get more. Write the message asking HR about the stipend.",
  },
  {
    id: "sd-misread-requirements",
    role: "Software Developer",
    title: "You built the wrong thing",
    situation:
      "You spent three days building a feature, then in the demo realised you misread one requirement and the core flow is wrong. Write the message to your manager right after the demo.",
  },
  {
    id: "sd-writing-tests-pushback",
    role: "Software Developer",
    title: "Pushback on writing tests",
    situation:
      "Your tech lead says your pull request needs unit tests before merging, but the sprint deadline is in two days and you think manual testing is enough for now. Write your reply.",
  },
  {
    id: "sd-estimate-slipped",
    role: "Software Developer",
    title: "Your estimate slipped",
    situation:
      "You estimated a task would take 2 days; it's now day 4 and you're about 80% done. Write the update you'd post to your project channel.",
  },
  {
    id: "sd-interview-technical-gap",
    role: "Software Developer",
    title: "Interview: missing skill",
    situation:
      "In an interview you're asked about Kubernetes, which you've never used. You know Docker well. Write what you'd actually say to the interviewer.",
  },
  // ---------- AI/ML Engineer ----------
  {
    id: "aml-late-deliverable",
    role: "AI/ML Engineer",
    title: "Late deliverable email",
    situation:
      "You promised your internship manager a model evaluation report by Friday. It's Thursday evening and the training runs took longer than expected, so you'll miss the deadline by two days. Write the message you'd send them now.",
  },
  {
    id: "aml-standup-blocked",
    role: "AI/ML Engineer",
    title: "You're blocked in standup",
    situation:
      "Daily standup tomorrow. Your model training job has failed three times with out-of-memory errors and you don't have cluster access to fix it. Write your 60-second update.",
  },
  {
    id: "aml-model-results-questioned",
    role: "AI/ML Engineer",
    title: "Your results are questioned",
    situation:
      "You present a model that improves accuracy by 3%. A senior engineer asks: 'Is that within noise? Did you compare against a proper baseline?' You didn't test statistical significance. Write your reply.",
  },
  {
    id: "aml-ask-senior-for-help",
    role: "AI/ML Engineer",
    title: "Asking a senior for help",
    situation:
      "You've been fighting data pipeline errors for 6 hours with no progress. A senior ML engineer on your team is free right now. Write the message asking for help.",
  },
  {
    id: "aml-vague-task",
    role: "AI/ML Engineer",
    title: "Handling a vague task",
    situation:
      "Your manager asks you to 'make the recommendations better' with no metric, dataset scope or timeline. Write the message you'd send to clarify what success means.",
  },
  {
    id: "aml-deploy-went-wrong",
    role: "AI/ML Engineer",
    title: "Your model underperforms in production",
    situation:
      "The model you deployed had 94% accuracy offline but is misclassifying real traffic badly. You've rolled it back to the rule-based fallback. Write the incident message to your team channel.",
  },
  {
    id: "aml-explain-delay-client",
    role: "AI/ML Engineer",
    title: "Explaining a delay to a client",
    situation:
      "You promised a client a working chatbot demo on Friday, but the fine-tuning results aren't good enough to show. Write the update email to the client.",
  },
  {
    id: "aml-decline-extra-work",
    role: "AI/ML Engineer",
    title: "Politely declining extra work",
    situation:
      "Your teammate asks you to also label a new dataset this week, but you're already at capacity training experiments for a deadline. Write your reply.",
  },
  {
    id: "aml-ask-for-feedback",
    role: "AI/ML Engineer",
    title: "Asking for feedback",
    situation:
      "You just finished your first two weeks as an ML intern. Write a short message to your supervisor asking for feedback on your performance so far.",
  },
  {
    id: "aml-teammate-disagreement",
    role: "AI/ML Engineer",
    title: "Disagreement about the approach",
    situation:
      "Your teammate insists on a simple logistic regression baseline; you want to try a fine-tuned transformer for the text classifier. Write the message to work through the disagreement.",
  },
  {
    id: "aml-tell-me-about-yourself",
    role: "AI/ML Engineer",
    title: "Tell me about yourself",
    situation:
      "An interviewer opens with: 'Tell me about yourself.' You're a second-year student who has done a Kaggle competition and one internship. Write your answer (60-120 words).",
  },
  {
    id: "aml-intern-stipend",
    role: "AI/ML Engineer",
    title: "Intern stipend question",
    situation:
      "You've been offered a 6-month AI internship. The offer mentions an allowance but no amount. Write the message asking HR about the stipend.",
  },
  {
    id: "aml-data-leak-confession",
    role: "AI/ML Engineer",
    title: "You found a data leak",
    situation:
      "A day after presenting great results, you discover your validation set overlapped with training data — the real performance is much worse. Write the message to your team correcting the record.",
  },
  {
    id: "aml-gpu-queue-conflict",
    role: "AI/ML Engineer",
    title: "GPU queue conflict",
    situation:
      "Your 8-hour training run is at 30% when a teammate asks you to kill it because they have an urgent experiment due to a client tomorrow. Write your reply.",
  },
  {
    id: "aml-estimate-slipped",
    role: "AI/ML Engineer",
    title: "Your experiment estimate slipped",
    situation:
      "You said the hyperparameter search would finish in 2 days; it's now day 4 and several runs still fail. Write the update you'd post to your project channel.",
  },
  // ---------- Data Analyst ----------
  {
    id: "da-late-deliverable",
    role: "Data Analyst",
    title: "Late deliverable email",
    situation:
      "You promised the marketing lead a churn analysis by Friday. It's Thursday evening and the data turned out much dirtier than expected, so you'll be two days late. Write the message you'd send now.",
  },
  {
    id: "da-standup-blocked",
    role: "Data Analyst",
    title: "You're blocked in standup",
    situation:
      "Daily standup tomorrow. The sales data you need lives in a database you have no access to, and your access request has been pending for two days. Write your 60-second update.",
  },
  {
    id: "da-numbers-challenged",
    role: "Data Analyst",
    title: "Your numbers are challenged",
    situation:
      "In a meeting, a regional manager says the quarterly dashboard shows their revenue 'wrong' and disputes your figures. You re-checked and the numbers are right. Write what you'd say to them after the meeting.",
  },
  {
    id: "da-ask-senior-for-help",
    role: "Data Analyst",
    title: "Asking a senior for help",
    situation:
      "You've spent 6 hours wrestling a SQL query that keeps returning duplicates and you can't spot why. A senior analyst is free right now. Write the message asking for help.",
  },
  {
    id: "da-vague-task",
    role: "Data Analyst",
    title: "Handling a vague request",
    situation:
      "The CEO's office asks you to 'pull some numbers on customer engagement' with no further detail, and they want it by tomorrow. Write the message clarifying what exactly they need.",
  },
  {
    id: "da-wrong-chart-sent",
    role: "Data Analyst",
    title: "You sent the wrong chart",
    situation:
      "You emailed a report with a chart that used the wrong date filter — it showed last month, not this month. A client noticed. Write the correction email.",
  },
  {
    id: "da-explain-delay-client",
    role: "Data Analyst",
    title: "Explaining a delay to a client",
    situation:
      "Your team promised a client their monthly report dashboard on Friday, but a data pipeline broke and you'll only be ready Monday. Your manager asks you to draft the client email.",
  },
  {
    id: "da-decline-extra-work",
    role: "Data Analyst",
    title: "Politely declining extra work",
    situation:
      "The sales team asks for ad-hoc deep-dives on three regions this week, but you're committed to the quarterly board deck. Write your reply to the sales lead.",
  },
  {
    id: "da-ask-for-feedback",
    role: "Data Analyst",
    title: "Asking for feedback",
    situation:
      "You just finished your first two weeks as a data analyst intern. Write a short message to your supervisor asking for feedback on your performance so far.",
  },
  {
    id: "da-teammate-disagreement",
    role: "Data Analyst",
    title: "Disagreement about the metric",
    situation:
      "Your teammate wants to report the signup metric as totals; you believe weekly active percentage is the honest measure for the stakeholder question. Write the message to work through the disagreement.",
  },
  {
    id: "da-tell-me-about-yourself",
    role: "Data Analyst",
    title: "Tell me about yourself",
    situation:
      "An interviewer opens with: 'Tell me about yourself.' You're a second-year student with one internship and coursework dashboards built on public data. Write your answer (60-120 words).",
  },
  {
    id: "da-intern-stipend",
    role: "Data Analyst",
    title: "Intern stipend question",
    situation:
      "You've been offered a 6-month analytics internship. The offer mentions an allowance but no amount. Write the message asking HR about the stipend.",
  },
  {
    id: "da-interview-sql-struggle",
    role: "Data Analyst",
    title: "Interview: SQL you can't recall",
    situation:
      "In an interview you're asked to write a window-function query live, and you blank on the exact syntax. You know the concepts. Write what you'd say to the interviewer.",
  },
  {
    id: "da-pressure-to-spin",
    role: "Data Analyst",
    title: "Pressure to spin the data",
    situation:
      "Your manager asks you to 'present the numbers in a way that makes the new feature look successful' for a leadership deck. The effect is real but small. Write your reply.",
  },
  {
    id: "da-stakeholder-over-email",
    role: "Data Analyst",
    title: "Stakeholder ignores your findings",
    situation:
      "You sent a careful analysis last week recommending against a launch; the team launched anyway and the results matched your warning. The product lead asks what you'd do differently. Write your reply.",
  },
  // ---------- Cybersecurity Analyst ----------
  {
    id: "cy-late-deliverable",
    role: "Cybersecurity Analyst",
    title: "Late deliverable email",
    situation:
      "You promised your manager a vulnerability summary by Friday. It's Thursday evening and a new critical finding needs deeper investigation, so you'll miss by two days. Write the message you'd send now.",
  },
  {
    id: "cy-standup-blocked",
    role: "Cybersecurity Analyst",
    title: "You're blocked in standup",
    situation:
      "Daily standup tomorrow. Your vulnerability scan keeps failing because the target team hasn't whitelisted the scanner IP, despite two reminders. Write your 60-second update.",
  },
  {
    id: "cy-false-alot-pushback",
    role: "Cybersecurity Analyst",
    title: "Findings dismissed as noise",
    situation:
      "Your weekly report flags 12 medium-severity findings. The infrastructure lead replies that most are 'noise from the scanner' and asks you to drop them. Write your response.",
  },
  {
    id: "cy-ask-senior-for-help",
    role: "Cybersecurity Analyst",
    title: "Asking a senior for help",
    situation:
      "You've spent 6 hours investigating suspicious logins and can't tell if it's a real intrusion or a VPN quirk. A senior SOC analyst is free right now. Write the message asking for help.",
  },
  {
    id: "cy-vague-task",
    role: "Cybersecurity Analyst",
    title: "Handling a vague task",
    situation:
      "Your manager asks you to 'check if our new web app is secure' with no scope, credentials documentation or timeline. Write the message clarifying what to test and what's out of scope.",
  },
  {
    id: "cy-phished-colleague",
    role: "Cybersecurity Analyst",
    title: "A colleague clicked the phish",
    situation:
      "An intern replies-all to an obvious phishing email with their password in the response. You're the junior analyst who noticed. Write the first message to your team about it.",
  },
  {
    id: "cy-explain-delay-client",
    role: "Cybersecurity Analyst",
    title: "Explaining a delay to a client",
    situation:
      "You promised a client the external pentest report Friday, but retesting the fixes needs another three days. Your manager asks you to draft the client email.",
  },
  {
    id: "cy-decline-extra-work",
    role: "Cybersecurity Analyst",
    title: "Politely declining extra work",
    situation:
      "Your teammate asks you to cover the weekend on-call log review while you're mid-way through a certification deadline. Write your reply.",
  },
  {
    id: "cy-ask-for-feedback",
    role: "Cybersecurity Analyst",
    title: "Asking for feedback",
    situation:
      "You just finished your first two weeks as a SOC intern. Write a short message to your supervisor asking for feedback on your performance so far.",
  },
  {
    id: "cy-teammate-disagreement",
    role: "Cybersecurity Analyst",
    title: "Disagreement about severity",
    situation:
      "You rated a misconfigured storage bucket as high severity; your teammate insists it's informational because 'no one knows the URL'. Write the message to work through the disagreement.",
  },
  {
    id: "cy-tell-me-about-yourself",
    role: "Cybersecurity Analyst",
    title: "Tell me about yourself",
    situation:
      "An interviewer opens with: 'Tell me about yourself.' You're a second-year student with a homelab, one CTF team, and one internship. Write your answer (60-120 words).",
  },
  {
    id: "cy-intern-stipend",
    role: "Cybersecurity Analyst",
    title: "Intern stipend question",
    situation:
      "You've been offered a 6-month security internship. The offer mentions an allowance but no amount. Write the message asking HR about the stipend.",
  },
  {
    id: "cy-urgent-out-of-hours",
    role: "Cybersecurity Analyst",
    title: "Urgent request after hours",
    situation:
      "At 9pm, a developer messages your personal number: 'Can you quickly review this firewall change before we push it live tonight?' It's not your on-call shift. Write your reply.",
  },
  {
    id: "cy-cvss-score-challenge",
    role: "Cybersecurity Analyst",
    title: "Interview: explaining a rating",
    situation:
      "In an interview, you're asked: 'You've rated a finding critical. The client says it's fine because it's an internal system. How do you respond?' Write the answer you'd give.",
  },
  {
    id: "cy-tools-gap",
    role: "Cybersecurity Analyst",
    title: "Interview: missing tool",
    situation:
      "In an interview you're asked about your experience with Splunk, which you've never used — you know ELK well. Write what you'd actually say to the interviewer.",
  },
];

/** All scenarios as a flat list (kept for compatibility). */
export const SCENARIOS: Scenario[] = BANK;

/** Scenarios for one target role. */
export function scenariosForRole(role: string): Scenario[] {
  return BANK.filter((s) => s.role === role).map(({ id, title, situation }) => ({
    id,
    title,
    situation,
  }));
}

export function getScenario(id: string): Scenario | undefined {
  return BANK.find((s) => s.id === id);
}
