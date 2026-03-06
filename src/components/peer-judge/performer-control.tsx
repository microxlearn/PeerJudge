'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Play, StopCircle, UserCheck, Loader2 } from 'lucide-react';
import { type Performance, type PerformerStatus } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Separator } from '../ui/separator';
import { useEffect, useState } from 'react';
import { Input } from '../ui/input';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '../ui/form';
import { Timestamp } from 'firebase/firestore';
import { studentRoster } from '@/lib/student-roster';

const setActiveFormSchema = z.object({
  name: z.string().trim().max(40, { message: "Name is too long." }).transform(val => val.toUpperCase()),
});
type SetActiveFormValues = z.infer<typeof setActiveFormSchema>;


interface PerformerControlProps {
    onSetPerformanceStatus: (status: PerformerStatus) => void;
    onSetActivePerformer: (name: string) => void;
    currentPerformance?: Performance;
    totalJudges: number;
    disabled?: boolean;
}

export default function PerformerControl({ 
    onSetPerformanceStatus,
    onSetActivePerformer,
    currentPerformance, 
    totalJudges,
    disabled = false,
}: PerformerControlProps) {
  const [isToggling, setIsToggling] = useState(false);
  const status = currentPerformance?.status;
  const votesCasted = currentPerformance?.voteCount ?? 0;
  const [timer, setTimer] = useState(300);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  
  const setActiveForm = useForm<SetActiveFormValues>({
    resolver: zodResolver(setActiveFormSchema),
    defaultValues: { name: '' },
  });

  const performerNameInput = setActiveForm.watch('name');

  useEffect(() => {
    if (performerNameInput) {
        const lowercasedInput = performerNameInput.toLowerCase();
        const filteredSuggestions = Object.entries(studentRoster)
            .filter(([regNo, name]) =>
                (name.toLowerCase().includes(lowercasedInput) || regNo.toLowerCase().includes(lowercasedInput))
                && name.toLowerCase() !== lowercasedInput
            )
            .map(([, name]) => name.toUpperCase())
            .slice(0, 5); // Limit to 5 suggestions
        setSuggestions(filteredSuggestions);
    } else {
        setSuggestions([]);
    }
  }, [performerNameInput]);

  const handleSuggestionClick = (name: string) => {
    setActiveForm.setValue('name', name, { shouldValidate: true });
    setSuggestions([]);
  };

  useEffect(() => {
    setActiveForm.reset({ name: currentPerformance?.performerName ?? '' });
    setSuggestions([]);
  }, [currentPerformance?.performerName, setActiveForm.reset]);


  function onSetActiveSubmit(data: SetActiveFormValues) {
    onSetActivePerformer(data.name);
    setSuggestions([]);
  }

  useEffect(() => {
    if (status === 'performing' && currentPerformance?.startedAt) {
        const intervalId = setInterval(() => {
            const startTime = (currentPerformance.startedAt as Timestamp).toMillis();
            const now = Date.now();
            const elapsed = now - startTime;
            const timeLeft = Math.max(0, 300 - Math.floor(elapsed / 1000));
            setTimer(timeLeft);

            if (timeLeft === 0) {
                clearInterval(intervalId);
            }
        }, 1000);

        // Initial calculation
        const startTime = (currentPerformance.startedAt as Timestamp).toMillis();
        const now = Date.now();
        const elapsed = now - startTime;
        const timeLeft = Math.max(0, 300 - Math.floor(elapsed / 1000));
        setTimer(timeLeft);

        return () => clearInterval(intervalId);
    } else {
        setTimer(300); // Reset countdown
    }
  }, [status, currentPerformance]);

  const handleTogglePerformance = () => {
    if (!currentPerformance || isToggling) return;

    const newStatus = currentPerformance.status === 'waiting' ? 'performing' : 'finished';
    
    setIsToggling(true);
    onSetPerformanceStatus(newStatus);

    // Simulate network latency and prevent rapid toggling
    setTimeout(() => {
        setIsToggling(false);
    }, 800);
  };

  const getStatusBadge = () => {
    if (disabled) return <Badge variant="destructive">Ended</Badge>;
    if (!currentPerformance) return <Badge variant="secondary">Idle</Badge>;
    switch (status) {
      case 'performing':
        return <Badge className="bg-green-500 hover:bg-green-500/90 text-primary-foreground border-green-600">Performing</Badge>;
      case 'finished':
        return <Badge variant="destructive">Finished</Badge>;
      case 'waiting':
      default:
        return <Badge variant="secondary">Waiting</Badge>;
    }
  };
  
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  }
  
  let performanceButton;
  if (!currentPerformance || disabled) {
    performanceButton = (
        <Button size="lg" disabled className="w-full">
            <UserCheck className="mr-2 h-4 w-4" />
            {disabled ? 'Session Ended' : 'Set performer to start'}
        </Button>
    );
  } else if (status === 'waiting') {
      performanceButton = (
          <Button size="lg" onClick={handleTogglePerformance} disabled={isToggling || disabled} className="w-full">
              {isToggling ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
              {isToggling ? 'Starting...' : 'Start Performance'}
          </Button>
      );
  } else if (status === 'performing') {
      performanceButton = (
          <Button size="lg" variant="destructive" onClick={handleTogglePerformance} disabled={isToggling || disabled} className="w-full">
              {isToggling ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <StopCircle className="mr-2 h-4 w-4" />}
              {isToggling ? 'Ending...' : 'End Performance'}
          </Button>
      );
  } else { // 'finished'
      performanceButton = (
          <Button size="lg" disabled className="w-full">
              <UserCheck className="mr-2 h-4 w-4" />
              Enter next performer
          </Button>
      );
  }


  return (
    <Card className="shadow-lg w-full border-primary/20 h-full flex flex-col">
      <CardHeader>
        <CardTitle className='flex justify-between items-center'>
            Active Performer
            {getStatusBadge()}
        </CardTitle>
        <CardDescription>
          Manually set performer and control the flow.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 flex-grow flex flex-col">
        <div className="space-y-2">
          <Form {...setActiveForm}>
              <form onSubmit={setActiveForm.handleSubmit(onSetActiveSubmit)} className="flex items-start gap-2">
                  <FormField
                      control={setActiveForm.control}
                      name="name"
                      render={({ field }) => (
                          <FormItem className="flex-grow relative">
                              <FormLabel className="sr-only">Active Performer Name</FormLabel>
                              <FormControl>
                                  <Input
                                    placeholder="Enter performer name..."
                                    {...field}
                                    onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                                    disabled={disabled}
                                    autoComplete="off"
                                  />
                              </FormControl>
                              {suggestions.length > 0 && (
                                <Card className="absolute z-10 w-full mt-1 bg-card border-border rounded-md shadow-lg">
                                  <CardContent className="p-0">
                                      <ul className="py-1">
                                          {suggestions.map((name) => (
                                              <li 
                                                  key={name} 
                                                  className="px-3 py-2 cursor-pointer hover:bg-accent rounded-sm"
                                                  onMouseDown={() => handleSuggestionClick(name)}
                                              >
                                                  {name}
                                              </li>
                                          ))}
                                      </ul>
                                  </CardContent>
                                </Card>
                              )}
                              <FormMessage />
                          </FormItem>
                      )}
                  />
                  <Button type="submit" disabled={disabled}>Set</Button>
              </form>
          </Form>
        </div>

        <Separator />

        <div className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed bg-muted/50 p-4 min-h-[140px] justify-center">
          <UserCheck className="h-10 w-10 text-primary" />
          <h3 className="text-2xl sm:text-3xl font-bold text-center break-all">
            {currentPerformance?.performerName ?? 'No one selected'}
          </h3>
           {!currentPerformance && (
            <p className="text-sm text-center text-muted-foreground mt-1">
                Enter a name to begin the session.
            </p>
          )}
        </div>
        
        <div className='grid grid-cols-2 gap-4 text-center pt-4'>
             <div>
                <p className='text-xs text-muted-foreground'>Timer</p>
                <p className='text-2xl font-bold font-mono'>{formatTime(timer)}</p>
            </div>
             <div>
                <p className='text-xs text-muted-foreground'>Votes</p>
                <p className='text-2xl font-bold'>{votesCasted} / {totalJudges}</p>
            </div>
        </div>

        <div className="grid grid-cols-1 gap-2 pt-4 mt-auto">
            {performanceButton}
        </div>
      </CardContent>
    </Card>
  );
}
