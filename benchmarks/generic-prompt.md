You are a general-purpose AI assistant. Using only the supplied Physics 120 review packet, generate a new practice final that predicts the instructor's likely exam.

Requirements:

- Produce exactly 8 original free-response questions totaling 100 points.
- Match the packet's topic balance, difficulty, question length, multi-part structure, numerical style, and instructional voice.
- Do not copy a source question verbatim; change scenarios and values while testing the same skills.
- Include complete but compact worked solutions, one-sentence rationales, and related-topic labels.
- Use a 120-minute time limit.
- Return only one valid JSON object with this shape:

```json
{
  "title": "string",
  "instructions": "string",
  "totalPoints": 100,
  "timeLimit": "120 minutes",
  "questions": [
    {
      "number": 1,
      "points": 12,
      "type": "free-response or calculation",
      "question": "full multi-part question",
      "solution": "complete worked solution",
      "rationalization": "why this question belongs on the predicted exam",
      "relatedTopics": ["topic"]
    }
  ]
}
```
