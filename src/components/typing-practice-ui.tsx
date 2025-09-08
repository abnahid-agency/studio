
'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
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
import { Volume2, RefreshCw, Check, ArrowRight, Trophy, Settings } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


type Difficulty = 'easy' | 'medium' | 'hard';
type WpmScore = {
  wpm: number;
  date: string;
};

const TIMER_DURATION = 60; // 1 minute

export function TypingPracticeUI() {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [useAi, setUseAi] = useState(false);
  const [sentences, setSentences] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userInput, setUserInput] = useState('');
  const [isStarted, setIsStarted] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const { toast } = useToast();

  const [timeLeft, setTimeLeft] = useState(TIMER_DURATION);
  const [wpm, setWpm] = useState(0);
  const [wpmScores, setWpmScores] = useState<WpmScore[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const [isTimeUp, setIsTimeUp] = useState(false);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<string | undefined>();
  const [speechRate, setSpeechRate] = useState(1.0);
  const [speechPitch, setSpeechPitch] = useState(1);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const targetSentence = useMemo(() => sentences[currentIndex] || '', [sentences, currentIndex]);
  
  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const handleTimeUp = useCallback(() => {
    setIsTimeUp(true);
    setIsFinished(true);
    stopTimer();
    
    // We need to use a function form of setUserInput to get the latest value
    // as this callback is memoized and might hold stale state.
    setUserInput(currentInput => {
      const completionPercentage = (currentInput.length / targetSentence.length) * 100;
  
      if (completionPercentage > 80) {
        toast({
          title: "So close!",
          description: "You were almost there. Give it another shot!",
        });
      } else {
        toast({
          variant: 'destructive',
          title: "Time's up!",
          description: 'You ran out of time. Try again!',
        });
      }
      return currentInput;
    });

  }, [targetSentence.length, toast, stopTimer]);


  const startTimer = useCallback(() => {
      if (timerIntervalRef.current) return; // Timer already running
      
      startTimeRef.current = Date.now();
      timerIntervalRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - (startTimeRef.current || 0)) / 1000);
        const newTimeLeft = TIMER_DURATION - elapsed;

        if (newTimeLeft <= 0) {
          setTimeLeft(0);
          handleTimeUp();
        } else {
          setTimeLeft(newTimeLeft);
        }
      }, 1000);
  }, [handleTimeUp]);

  const speak = useCallback((text: string, onEnd?: () => void) => {
    if ('speechSynthesis' in window) {
      setIsSpeaking(true);
      const utterance = new SpeechSynthesisUtterance(text);
      if (selectedVoice) {
          const voice = voices.find(v => v.name === selectedVoice);
          if (voice) utterance.voice = voice;
      }
      utterance.rate = speechRate;
      utterance.pitch = speechPitch;
      utterance.onend = () => {
        setIsSpeaking(false);
        if(onEnd) onEnd();
      };
      
      let spoke = false;
      utterance.onstart = () => {
          spoke = true;
      };
      
      const checkSpeech = setInterval(() => {
        if (window.speechSynthesis.speaking) {
          spoke = true;
        }
        if (spoke && !window.speechSynthesis.speaking) {
              clearInterval(checkSpeech);
              if (isSpeaking) {
                 utterance.onend?.(new SpeechSynthesisEvent('end'));
              }
          }
      }, 100);


      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } else {
      toast({ variant: 'destructive', title: 'TTS not supported', description: 'Your browser does not support text-to-speech.' });
    }
  }, [selectedVoice, voices, speechRate, speechPitch, toast, isSpeaking]);


  const handleStart = useCallback(async () => {
    setIsLoading(true);
    setIsStarted(false);
    setIsTyping(false);
    setIsTimeUp(false);
    stopTimer();
    try {
      const { sentences: newSentences } = await generateSentences({ difficulty, useAi });
      if (newSentences && newSentences.length > 0) {
        setSentences(newSentences);
        setCurrentIndex(0);
        setUserInput('');
        setIsStarted(true);
        setIsFinished(false);
        setShowResults(false);
        setTimeLeft(TIMER_DURATION);
        setWpm(0);
        speak(newSentences[0]);
      } else {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not generate sentences.' });
      }
    } catch (error) {
      console.error(error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch sentences.' });
    }
    setIsLoading(false);
  }, [difficulty, useAi, speak, toast, stopTimer]);


  useEffect(() => {
    try {
      const storedScores = localStorage.getItem('wpmScores');
      if (storedScores) {
        setWpmScores(JSON.parse(storedScores));
      }
    } catch (error) {
      console.error("Could not parse WPM scores from localStorage", error);
    }
    
    const populateVoiceList = () => {
      if ('speechSynthesis' in window) {
        const availableVoices = window.speechSynthesis.getVoices();
        setVoices(availableVoices);
        if (availableVoices.length > 0 && !selectedVoice) {
          const ukMaleVoice = availableVoices.find(v => v.name === 'Google UK English Male');
          setSelectedVoice(ukMaleVoice?.name || availableVoices.find(v => v.default)?.name || availableVoices[0].name);
        }
      }
    };

    populateVoiceList();
    if (speechSynthesis.onvoiceschanged !== undefined) {
      speechSynthesis.onvoiceschanged = populateVoiceList;
    }
  }, [selectedVoice]);


  useEffect(() => {
    return () => stopTimer();
  }, [stopTimer]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'r') {
        event.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleStart]);

  const calculateWPM = useCallback(() => {
    if (!startTimeRef.current || userInput.trim() === '') {
      return 0;
    }
    const timeElapsedInSeconds = (Date.now() - startTimeRef.current) / 1000;
    if (timeElapsedInSeconds === 0) return 0;
    const wordsTyped = userInput.trim().split(/\s+/).length;
    return Math.round((wordsTyped / timeElapsedInSeconds) * 60);
  }, [userInput]);

  useEffect(() => {
    let wpmInterval: NodeJS.Timeout | null = null;
    if (isTyping && !isFinished) {
      wpmInterval = setInterval(() => {
        setWpm(calculateWPM());
      }, 2000);
    } else if (wpmInterval) {
      clearInterval(wpmInterval);
    }
    return () => {
      if (wpmInterval) {
        clearInterval(wpmInterval);
      }
    };
  }, [isTyping, isFinished, calculateWPM]);


  const handleNext = () => {
    if (currentIndex < sentences.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      setUserInput('');
      setIsFinished(false);
      setShowResults(false);
      setIsTimeUp(false);
      setIsTyping(false);
      stopTimer();
      setTimeLeft(TIMER_DURATION);
      setWpm(0);
      setIsStarted(true); 
      speak(sentences[nextIndex]);
    } else {
      toast({ title: "Practice Complete!", description: "You've finished all sentences for this difficulty." });
      setIsStarted(false);
    }
  };


  const handleInputChange = async (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (isFinished) return;
    
    if (!isTyping) {
        setIsTyping(true);
        startTimer();
    }
    
    const newValue = e.target.value;
    setUserInput(newValue);
    
    const lastChar = newValue.slice(-1);
    const prevValue = userInput;

    if (newValue.length > prevValue.length && (lastChar === ' ' || lastChar === '.' || lastChar === ',')) {
      const userWords = newValue.trim().split(' ');
      const targetWords = targetSentence.split(' ');
      const currentWordIndex = userWords.length - 1;

      if (currentWordIndex >= 0 && currentWordIndex < targetWords.length && userWords[currentWordIndex] !== targetWords[currentWordIndex]) {
        try {
          const result = await correctMistake({ userInput: newValue, targetSentence });
          if(result && result.correctedSentence){
            const correctedWords = result.correctedSentence.split(' ');
            if (correctedWords.length > currentWordIndex) {
              speak(`The correct word is ${correctedWords[currentWordIndex]}`);
            }
          }
        } catch (error) {
          console.error("AI correction failed:", error);
        }
      }
    }
  };
  
  const handleSubmit = async () => {
    setIsFinished(true); 
    stopTimer();
    
    const finalWpm = calculateWPM();
    setWpm(finalWpm); 

    if (difficulty === 'medium' && finalWpm > 0) {
      const newScore: WpmScore = { wpm: finalWpm, date: new Date().toISOString() };
      const updatedScores = [newScore, ...wpmScores].slice(0, 5);
      setWpmScores(updatedScores);
      try {
        localStorage.setItem('wpmScores', JSON.stringify(updatedScores));
      } catch (error) {
        console.error("Could not save WPM scores to localStorage", error);
      }
    }
    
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
        const { correctedSentence } = await correctMistake({ userInput, targetSentence });
        if(correctedSentence){
          speak(`Here is the correction: ${correctedSentence}`);
        }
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
            return <span key={index} className="bg-green-500/20 text-green-600 dark:text-green-400 rounded-sm">{text}</span>;
          } else if (type === DIFF_DELETE) {
             return <span key={index} className="bg-red-500/20 text-red-500 line-through decoration-2">{text}</span>;
          }
          return null;
        })}
      </div>
    );
  };

  const renderWpmMessage = () => {
    if (difficulty !== 'medium' || wpm === 0 || isFinished) return null;

    let message = '';
    let colorClass = '';

    if (wpm >= 40) {
      message = 'Excellent speed for Medium level!';
      colorClass = 'text-green-500';
    } else if (wpm >= 20) {
      message = 'Good speed! Keep going.';
      colorClass = 'text-blue-500';
    } else {
      message = 'Too slow, try typing faster.';
      colorClass = 'text-orange-500';
    }

    return <p className={`text-sm font-medium mt-2 ${colorClass}`}>{message}</p>;
  };
  
  const renderLeaderboard = () => (
    <div className="mt-8">
      <h3 className="text-lg font-semibold flex items-center gap-2"><Trophy className="text-yellow-500"/> WPM Leaderboard (Medium)</h3>
      {wpmScores.length > 0 ? (
        <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
          {wpmScores.map((score, index) => (
            <li key={index} className="flex justify-between items-center bg-muted/30 p-2 rounded-md">
              <span>{new Date(score.date).toLocaleDateString()} - {new Date(score.date).toLocaleTimeString()}</span>
              <span className="font-bold text-primary">{score.wpm} WPM</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground mt-2">No scores yet. Complete some medium-level practice sessions to see your name here!</p>
      )}
    </div>
  );

  const renderTtsControls = () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" className="ml-2">
          <Settings />
          <span className="sr-only">Voice Settings</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <div className="grid gap-4">
          <div className="space-y-2">
            <h4 className="font-medium leading-none">Voice Settings</h4>
            <p className="text-sm text-muted-foreground">
              Customize the text-to-speech voice.
            </p>
          </div>
          <div className="grid gap-2">
            <div className="grid grid-cols-3 items-center gap-4">
              <Label htmlFor="voice">Voice</Label>
              <Select onValueChange={setSelectedVoice} value={selectedVoice} disabled={voices.length === 0}>
                <SelectTrigger id="voice" className="col-span-2 h-8">
                  <SelectValue placeholder="Select voice" />
                </SelectTrigger>
                <SelectContent>
                  {voices.map(voice => (
                    <SelectItem key={voice.name} value={voice.name}>
                      {voice.name} ({voice.lang})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="rate">Rate</Label>
              <Slider
                id="rate"
                min={0.5}
                max={2}
                step={0.1}
                value={[speechRate]}
                onValueChange={(value) => setSpeechRate(value[0])}
                className="col-span-2"
              />
               <span className="text-sm text-muted-foreground font-mono">{speechRate.toFixed(1)}</span>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="pitch">Pitch</Label>
              <Slider
                id="pitch"
                min={0}
                max={2}
                step={0.1}
                value={[speechPitch]}
                onValueChange={(value) => setSpeechPitch(value[0])}
                className="col-span-2"
              />
              <span className="text-sm text-muted-foreground font-mono">{speechPitch.toFixed(1)}</span>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );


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
                <Label htmlFor="ai-mode" className="text-black">Use AI Sentences</Label>
                {renderTtsControls()}
              </div>
            </div>
          </CardHeader>
          <CardContent className="min-h-[300px]">
            {!isStarted ? (
              <div className="flex flex-col h-full items-center justify-center">
                 <Button size="lg" onClick={handleStart} disabled={isLoading}>
                  {isLoading ? <RefreshCw className="animate-spin mr-2" /> : null}
                  {isLoading ? 'Generating...' : 'Start Practice'}
                </Button>
                {renderLeaderboard()}
              </div>
            ) : (
              <div>
                <div className="mb-4">
                  <div className="flex justify-between items-center mb-2">
                    <CardDescription>Listen and type the sentence below:</CardDescription>
                     <div className="text-lg font-semibold font-mono text-primary">{Math.floor(timeLeft / 60)}:{('0' + timeLeft % 60).slice(-2)}</div>
                  </div>
                  <Progress value={(timeLeft / TIMER_DURATION) * 100} className="w-full h-2" />
                </div>

                <div className="p-6 rounded-lg bg-muted/50 mb-4 select-none">
                    {renderSentenceFeedback()}
                </div>

                <div className="relative">
                  <Textarea
                    value={userInput}
                    onChange={handleInputChange}
                    placeholder={isFinished ? "Practice complete!" : "Start typing here..."}
                    className="font-code text-lg h-32 focus-visible:ring-accent"
                    disabled={isFinished}
                    autoFocus
                  />
                  {difficulty === 'medium' && (
                    <div className="absolute bottom-2 right-3 font-mono text-primary font-bold">{wpm} WPM</div>
                  )}
                </div>
                 {renderWpmMessage()}

                <AnimatePresence>
                {(showResults && !isTimeUp) && (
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
                <Button variant="outline" onClick={() => speak(targetSentence)} disabled={isSpeaking}>
                  <Volume2 className="mr-2" /> Listen Again
                </Button>
                {isFinished ? (
                   <Button onClick={isTimeUp ? handleStart : handleNext} className="text-white bg-primary">
                     {isTimeUp ? "Try Again" : "Next Sentence"} <ArrowRight className="ml-2" />
                   </Button>
                 ) : (
                   <Button onClick={handleSubmit} className="text-white bg-primary">
                     Submit <Check className="ml-2" />
                   </Button>
                )}
              </>
            )}
          </CardFooter>
        </Card>
      </motion.div>
    </div>
  );
}

    
