
'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { diff_match_patch, DIFF_DELETE, DIFF_INSERT, DIFF_EQUAL } from 'diff-match-patch';
import { generateSentences } from '@/ai/flows/generate-sentences';
import { correctMistake } from '@/ai/flows/auto-correct-mistakes';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { Volume2, RefreshCw, Check, X, ArrowRight } from 'lucide-react';

type Difficulty = 'easy' | 'medium' | 'hard';

export function TypingPracticeUI() {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [useAi, setUseAi] = useState(false);
  const [sentences, setSentences] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userInput, setUserInput] = useState('');
  const [isStarted, setIsStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { toast } = useToast();

  const targetSentence = useMemo(() => sentences[currentIndex] || '', [sentences, currentIndex]);

  const speak = (text: string, onEnd?: () => void) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.onend = onEnd || null;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } else {
      toast({ variant: 'destructive', title: 'TTS not supported', description: 'Your browser does not support text-to-speech.' });
    }
  };

  const playCorrectionAudio = (audioDataUri: string) => {
    if (audioRef.current) {
      audioRef.current.src = audioDataUri;
      audioRef.current.play().catch(e => console.error("Audio playback failed", e));
    }
  };

  const handleStart = async () => {
    setIsLoading(true);
    try {
      const { sentences: newSentences } = await generateSentences({ difficulty, useAi });
      if (newSentences && newSentences.length > 0) {
        setSentences(newSentences);
        setCurrentIndex(0);
        setUserInput('');
        setIsStarted(true);
        setIsFinished(false);
        setShowResults(false);
        speak(newSentences[0]);
      } else {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not generate sentences.' });
      }
    } catch (error) {
      console.error(error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch sentences.' });
    }
    setIsLoading(false);
  };

  const handleNext = () => {
    if (currentIndex < sentences.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      setUserInput('');
      setIsFinished(false);
      setShowResults(false);
      speak(sentences[nextIndex]);
    } else {
      toast({ title: "Practice Complete!", description: "You've finished all sentences for this difficulty." });
      setIsStarted(false);
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    const lastChar = newValue.slice(-1);
    const prevValue = userInput;

    setUserInput(newValue);

    if (newValue.length > prevValue.length && (lastChar === ' ' || lastChar === '.' || lastChar === ',')) {
      const userWords = newValue.trim().split(' ');
      const targetWords = targetSentence.split(' ');
      const currentWordIndex = userWords.length - 1;

      if (userWords[currentWordIndex] !== targetWords[currentWordIndex]) {
        try {
          const { feedbackAudio } = await correctMistake({ userInput: newValue, targetSentence });
          playCorrectionAudio(feedbackAudio);
        } catch (error) {
          console.error("AI correction failed:", error);
        }
      }
    }
  };
  
  const handleSubmit = async () => {
    setIsFinished(true);
    if (userInput.trim() === targetSentence) {
      toast({
        title: '✅ Correct! Good job.',
        description: 'Moving to the next sentence.',
      });
      setTimeout(handleNext, 1500);
    } else {
      setShowResults(true);
      toast({
        variant: 'destructive',
        title: 'Incorrect',
        description: 'Check the highlighted mistakes below.',
      });
      try {
        const { feedbackAudio } = await correctMistake({ userInput, targetSentence });
        playCorrectionAudio(feedbackAudio);
      } catch(error) {
        console.error("AI correction failed on submit:", error);
      }
    }
  };

  const renderSentenceFeedback = () => {
    return (
      <p className="text-2xl/relaxed font-code tracking-wider font-light">
        {targetSentence.split('').map((char, index) => {
          let colorClass = 'text-muted-foreground/50 dark:text-muted-foreground/30';
          if (index < userInput.length) {
            colorClass = char === userInput[index] ? 'text-green-500' : 'text-red-500 bg-red-500/10 rounded-sm';
          }
          return (
            <span key={index} className={colorClass}>
              {char}
            </span>
          );
        })}
      </p>
    );
  };
  
  const renderSubmissionDiff = () => {
    const dmp = new diff_match_patch();
    const diffs = dmp.diff_main(targetSentence, userInput.trim());
    dmp.diff_cleanupSemantic(diffs);

    return (
      <div className="mt-4 rounded-md border bg-muted/50 p-4 font-code text-lg">
        {diffs.map(([type, text], index) => {
          if (type === DIFF_EQUAL) {
            return <span key={index}>{text}</span>;
          } else if (type === DIFF_INSERT) {
            return <span key={index} className="bg-red-500/20 text-red-500 line-through decoration-2">{text}</span>;
          } else if (type === DIFF_DELETE) {
            return <span key={index} className="bg-green-500/20 text-green-600 dark:text-green-400 rounded-sm">{text}</span>;
          }
          return null;
        })}
      </div>
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <header className="text-center mb-8">
          <h1 className="text-5xl font-headline font-bold text-primary">TypeSpeak Trainer</h1>
          <p className="text-muted-foreground mt-2 text-lg">Practice typing by listening to AI-generated sentences.</p>
        </header>

        <Card className="shadow-2xl shadow-primary/10">
          <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <Tabs value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty)}>
                <TabsList>
                  <TabsTrigger value="easy">Easy</TabsTrigger>
                  <TabsTrigger value="medium">Medium</TabsTrigger>
                  <TabsTrigger value="hard">Hard</TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="flex items-center space-x-2">
                <Switch id="ai-mode" checked={useAi} onCheckedChange={setUseAi} />
                <Label htmlFor="ai-mode">Use AI Sentences</Label>
              </div>
            </div>
          </CardHeader>
          <CardContent className="min-h-[250px]">
            {!isStarted ? (
              <div className="flex h-full items-center justify-center">
                <Button size="lg" onClick={handleStart} disabled={isLoading}>
                  {isLoading ? <RefreshCw className="animate-spin mr-2" /> : null}
                  {isLoading ? 'Generating...' : 'Start Practice'}
                </Button>
              </div>
            ) : (
              <div>
                <CardDescription className="mb-4">Listen and type the sentence below:</CardDescription>
                <div className="p-6 rounded-lg bg-muted/50 mb-4 select-none">
                    {renderSentenceFeedback()}
                </div>
                <Textarea
                  value={userInput}
                  onChange={handleInputChange}
                  placeholder="Start typing here..."
                  className="font-code text-lg h-32 focus-visible:ring-accent"
                  disabled={isFinished}
                />
                <AnimatePresence>
                {showResults && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <h3 className="text-md font-semibold mt-4 mb-2 text-muted-foreground">Correction:</h3>
                    {renderSubmissionDiff()}
                  </motion.div>
                )}
                </AnimatePresence>
              </div>
            )}
          </CardContent>
          <CardFooter className="flex justify-end gap-2">
            {isStarted && (
              <>
                <Button variant="outline" onClick={() => speak(targetSentence)}>
                  <Volume2 className="mr-2" /> Listen Again
                </Button>
                {isFinished ? (
                   <Button onClick={handleNext}>
                     Next Sentence <ArrowRight className="ml-2" />
                   </Button>
                 ) : (
                   <Button onClick={handleSubmit}>
                     Submit <Check className="ml-2" />
                   </Button>
                )}
              </>
            )}
          </CardFooter>
        </Card>
      </motion.div>
      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
