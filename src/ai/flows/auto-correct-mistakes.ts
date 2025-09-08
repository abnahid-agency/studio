// src/ai/flows/auto-correct-mistakes.ts
'use server';

/**
 * @fileOverview This file defines a Genkit flow for providing real-time auto-corrections for typing mistakes using AI.
 *
 * - correctMistake - a function that takes user input and the target sentence, and identifies mistakes.
 * - CorrectMistakeInput - The input type for the correctMistake function.
 * - CorrectMistakeOutput - The return type for the correctMistake function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const CorrectMistakeInputSchema = z.object({
  userInput: z
    .string()
    .describe('The sentence the user has typed.'),
  targetSentence: z.string().describe('The correct sentence the user is trying to type.'),
});
export type CorrectMistakeInput = z.infer<typeof CorrectMistakeInputSchema>;

const CorrectMistakeOutputSchema = z.object({
  correctedSentence: z.string().describe('The AI-corrected sentence.'),
});
export type CorrectMistakeOutput = z.infer<typeof CorrectMistakeOutputSchema>;

export async function correctMistake(input: CorrectMistakeInput): Promise<CorrectMistakeOutput> {
  return correctMistakeFlow(input);
}

const correctMistakePrompt = ai.definePrompt({
  name: 'correctMistakePrompt',
  input: {schema: CorrectMistakeInputSchema},
  output: {schema: z.object({ correctedSentence: z.string().describe('The AI-corrected sentence.')}) },
  prompt: `You are a helpful AI assistant specializing in providing typing corrections. 
  Given the user's input and the target sentence, identify any mistakes (misspellings, missing punctuation, etc.) 
  and provide a corrected sentence. Only provide the corrected sentence and nothing else.

  User Input: {{{userInput}}}
  Target Sentence: {{{targetSentence}}}
  `,
});

const correctMistakeFlow = ai.defineFlow(
  {
    name: 'correctMistakeFlow',
    inputSchema: CorrectMistakeInputSchema,
    outputSchema: CorrectMistakeOutputSchema,
  },
  async input => {
    const {output} = await correctMistakePrompt(input);
    const correctedSentence = output?.correctedSentence || input.targetSentence;

    return {
      correctedSentence: correctedSentence,
    };
  }
);
