export interface Scenario {
  id: string;
  title: string;
  situation: string;
}

export const SCENARIOS: Scenario[] = [
  {
    id: "late-deliverable",
    title: "Late deliverable email",
    situation:
      "You promised your internship manager a report by Friday. It's Thursday evening and you realise you'll miss the deadline by two days. Write the message you'd send them now.",
  },
  {
    id: "decline-extra-work",
    title: "Politely declining extra work",
    situation:
      "A teammate asks you to take on another task this week, but you're already at capacity with your own deadlines. Write your reply declining the request while keeping the relationship positive.",
  },
  {
    id: "ask-for-feedback",
    title: "Asking for feedback",
    situation:
      "You just finished your first two weeks at a part-time job. Write a short message to your supervisor asking for feedback on your performance so far.",
  },
  {
    id: "teammate-disagreement",
    title: "Disagreement with a teammate",
    situation:
      "Your project teammate wants to build the feature one way; you believe another approach is better and have reasons. Write the message you'd send to work through the disagreement.",
  },
  {
    id: "tell-me-about-yourself",
    title: "Tell me about yourself",
    situation:
      "An interviewer opens with: 'Tell me about yourself.' You're a second-year student with one internship and some coursework projects. Write your answer (60-120 words).",
  },
];

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}
