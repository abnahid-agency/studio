// src/ai/flows/generate-sentences.ts
'use server';

/**
 * @fileOverview A flow to generate typing practice sentences using AI, with fallback to a JSON sentence bank.
 *
 * - generateSentences - A function that generates sentences based on difficulty.
 * - GenerateSentencesInput - The input type for the generateSentences function.
 * - GenerateSentencesOutput - The return type for the generateSentences function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const sentencesJson = {
  easy: [
    'The cat is on the mat.',
    'I love playing football.',
    'Typing is fun.',
  ],
  medium: [
    'Learning to type quickly requires daily practice.',
    'The environment must be protected for future generations.',
  ],
  hard: [
    'Artificial intelligence enhances human-computer interaction seamlessly.',
    'Complex algorithms drive the foundation of modern cryptography.',
  ],
};

const GenerateSentencesInputSchema = z.object({
  difficulty: z.enum(['easy', 'medium', 'hard']).describe('The difficulty level of the sentences to generate.'),
  useAi: z.boolean().describe('Whether to use AI to generate sentences.'),
});
export type GenerateSentencesInput = z.infer<typeof GenerateSentencesInputSchema>;

const GenerateSentencesOutputSchema = z.object({
  sentences: z.array(z.string()).describe('The generated sentences.'),
});
export type GenerateSentencesOutput = z.infer<typeof GenerateSentencesOutputSchema>;

export async function generateSentences(input: GenerateSentencesInput): Promise<GenerateSentencesOutput> {
  return generateSentencesFlow(input);
}

const generateSentencesPrompt = ai.definePrompt({
  name: 'generateSentencesPrompt',
  input: { schema: GenerateSentencesInputSchema },
  output: { schema: GenerateSentencesOutputSchema },
  prompt: `You are a sentence generator for a typing practice application.
Generate 3 unique sentences of {{difficulty}} difficulty.
The sentences should cover a wide variety of topics to avoid repetition.
Crucially, create sentences that are excellent for typing practice by including a diverse range of characters and key combinations, helping the user to practice all keys on a standard QWERTY keyboard.
Each sentence should be between 8 and 25 words long.

Output sentences:`,
});

const generateSentencesFlow = ai.defineFlow(
  {
    name: 'generateSentencesFlow',
    inputSchema: GenerateSentencesInputSchema,
    outputSchema: GenerateSentencesOutputSchema,
  },
  async input => {
    if (input.useAi) {
      try {
        const { output } = await generateSentencesPrompt(input);
        if (output && output.sentences) {
          return { sentences: output.sentences };
        } else {
          console.warn('AI generation failed, falling back to JSON.');
          return { sentences: sentencesJson[input.difficulty] };
        }
      } catch (error) {
        console.error('Error during AI generation:', error);
        return { sentences: sentencesJson[input.difficulty] };
      }
    }
    return { sentences: sentencesJson[input.difficulty] };
  }
);
