// src/ai/flows/auto-correct-mistakes.ts
'use server';

/**
 * @fileOverview This file defines a Genkit flow for providing real-time auto-corrections for typing mistakes using AI.
 *
 * - correctMistake - a function that takes user input and the target sentence, identifies mistakes, and provides corrections using text-to-speech.
 * - CorrectMistakeInput - The input type for the correctMistake function.
 * - CorrectMistakeOutput - The return type for the correctMistake function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { googleAI } from '@genkit-ai/googleai';
import wav from 'wav';

const CorrectMistakeInputSchema = z.object({
  userInput: z
    .string()
    .describe('The sentence the user has typed.'),
  targetSentence: z.string().describe('The correct sentence the user is trying to type.'),
});
export type CorrectMistakeInput = z.infer<typeof CorrectMistakeInputSchema>;

const CorrectMistakeOutputSchema = z.object({
  correctedSentence: z.string().describe('The AI-corrected sentence.'),
  feedbackAudio: z.string().describe('Audio data URI containing the AI feedback in speech format.'),
});
export type CorrectMistakeOutput = z.infer<typeof CorrectMistakeOutputSchema>;

export async function correctMistake(input: CorrectMistakeInput): Promise<CorrectMistakeOutput> {
  return correctMistakeFlow(input);
}

const correctMistakePrompt = ai.definePrompt({
  name: 'correctMistakePrompt',
  input: {schema: CorrectMistakeInputSchema},
  output: {schema: z.string().describe('The AI-corrected sentence.')},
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
    const correctedSentence = output || input.targetSentence;

    const {media} = await ai.generate({
      model: googleAI.model('gemini-2.5-flash-preview-tts'),
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {voiceName: 'Algenib'},
            speakingRate: 0.9,
          },
        },
      },
      prompt: `Here is the mistake the user made in the sentence: ${input.userInput}. The correct sentence is: ${correctedSentence}`, // Use the AI-corrected sentence for TTS
    });

    if (!media) {
      throw new Error('No media returned from TTS.');
    }

    const audioBuffer = Buffer.from(
      media.url.substring(media.url.indexOf(',') + 1),
      'base64'
    );

    const feedbackAudio = 'data:audio/wav;base64,' + (await toWav(audioBuffer));

    return {
      correctedSentence: correctedSentence!,
      feedbackAudio,
    };
  }
);

async function toWav(
  pcmData: Buffer,
  channels = 1,
  rate = 24000,
  sampleWidth = 2
): Promise<string> {
  return new Promise((resolve, reject) => {
    const writer = new wav.Writer({
      channels,
      sampleRate: rate,
      bitDepth: sampleWidth * 8,
    });

    let bufs = [] as any[];
    writer.on('error', reject);
    writer.on('data', function (d) {
      bufs.push(d);
    });
    writer.on('end', function () {
      resolve(Buffer.concat(bufs).toString('base64'));
    });

    writer.write(pcmData);
    writer.end();
  });
}
