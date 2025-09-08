# **App Name**: TypeSpeak Trainer

## Core Features:

- Sentence Generation: Generate sentences based on difficulty (Easy, Medium, Hard) using a local JSON bank. Can be configured to use OpenAI API (gpt-4o-mini tool) as a tool to augment the content.
- Text-to-Speech: Use the Web Speech API to speak generated sentences aloud when the user starts the exercise.
- Typing Input and Feedback: Provide a textbox for users to type the sentence. Highlight correct characters in green and incorrect ones in red in real time using diff-match-patch.
- Auto Correction: If the user makes a mistake, such as a misspelled word or missing punctuation, use TTS to verbally correct the mistake in real-time.
- Submission and Scoring: Allow users to submit their attempt. Display a success message if correct, or highlight errors and replay correct sentence with TTS if incorrect.

## Style Guidelines:

- Primary color: Deep sky blue (#42A5F5) to evoke feelings of calm focus, and intellectual curiosity, in support of learning. 
- Background color: Light blue (#E3F2FD) providing a soft, unobtrusive background that is easy on the eyes for prolonged use.
- Accent color: Violet (#9C27B0) for interactive elements, providing good contrast without causing strain. 
- Body and headline font: 'PT Sans', a humanist sans-serif suitable for headlines or body text, will give the site a friendly, modern feel that is easy on the eyes for long typing sessions. 
- Code font: 'Source Code Pro' for displaying code snippets.
- Use simple, clear icons from a set like Material Design Icons to represent different levels and actions. 
- Subtle animations via framer-motion for feedback messages, making corrections and confirmations clear without being distracting.