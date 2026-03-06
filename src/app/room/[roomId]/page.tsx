'use client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { useState, useEffect, useRef } from 'react';
import { useDoc, useCollection, useFirebase, useUser, useMemoFirebase } from '@/firebase';
import { doc, runTransaction, collection, query, orderBy, increment, Timestamp } from 'firebase/firestore';
import { type Room, type Performance, type Participant, type IssueReport, PerformerStatus } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Home, Trophy, Users, Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { motion } from 'framer-motion';
import { useParams, useRouter } from 'next/navigation';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import LeaderboardPanel from '@/components/peer-judge/leaderboard-panel';
import JudgeParticipantsList from '@/components/peer-judge/judge-participants-list';
import JudgeHeader from '@/components/peer-judge/judge-header';
import { cn } from '@/lib/utils';

function JudgePageSkeleton() {
  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-muted/50 p-4">
      <Card className="w-full max-w-md p-8">
        <Skeleton className="h-8 w-3/4 mb-2" />
        <Skeleton className="h-4 w-1/2 mb-8" />
        <Skeleton className="h-20 w-full mb-6" />
        <Skeleton className="h-10 w-full mb-6" />
        <Skeleton className="h-12 w-full" />
      </Card>
    </div>
  );
}

function WaitingScreen({ 
    performerName,
    totalScore,
    voteCount,
    totalJudges,
    hasVoted,
    performanceStatus
}: { 
    performerName: string | null;
    totalScore?: number;
    voteCount?: number;
    totalJudges?: number;
    hasVoted?: boolean;
    performanceStatus?: PerformerStatus;
}) {
  const getMessage = () => {
    if (!performerName) {
      return "The host has not selected a performer yet. Please wait.";
    }
    
    switch (performanceStatus) {
        case 'waiting':
            return `Waiting for ${performerName} to perform. Please stand by.`;
        case 'performing':
            if (hasVoted) {
                 return `Your vote for ${performerName} has been recorded. Waiting for others.`;
            }
            return `Judging is live for ${performerName}.`;
        case 'finished':
            return `The performance by ${performerName} has finished. Waiting for the next performer.`;
        default:
            return "The session is live. Please wait for the host's instructions.";
    }
  };

  const [displayedScore, setDisplayedScore] = useState(totalScore ?? 0);
  const animationFrameRef = useRef<number>();
  const isInitialMount = useRef(true);

  useEffect(() => {
    if (isInitialMount.current) {
        isInitialMount.current = false;
        setDisplayedScore(totalScore ?? 0);
        return;
    }

    const endValue = totalScore ?? 0;
    const startValue = displayedScore;

    if (startValue === endValue) {
      return;
    }
    
    if (endValue < startValue) {
        setDisplayedScore(endValue);
        return;
    }

    const duration = 500;
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (!startTime) {
        startTime = timestamp;
      }

      const elapsed = timestamp - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const newScore = Math.round(startValue + (endValue - startValue) * easedProgress);

      setDisplayedScore(newScore);

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate);
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [totalScore]);

  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center bg-muted/50 p-4 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md"
      >
        <Card className="p-6">
          <CardHeader className="p-0">
            <CardTitle className="text-2xl">
              {hasVoted ? "Vote Submitted" : "Please Wait"}
            </CardTitle>
            <CardDescription className="text-base mt-2 min-h-[40px]">
              {getMessage()}
            </CardDescription>
          </CardHeader>
          {performerName && (
          <CardContent className="mt-4 p-0">
              <div className="text-center space-y-2 p-4 rounded-lg bg-background">
                  <p className="text-sm text-muted-foreground">Total Score for <span className="font-bold text-primary">{performerName}</span></p>
                  <p className="text-6xl font-bold text-primary">{displayedScore}</p>
                  <div className="flex justify-center text-sm text-muted-foreground pt-2">
                      <span className="text-center">{`Votes: ${voteCount ?? 0} / ${totalJudges ?? 0}`}</span>
                  </div>
              </div>
          </CardContent>
          )}
        </Card>
      </motion.div>
    </div>
  );
}

function SessionEndedScreen() {
    const router = useRouter();

    useEffect(() => {
        const timer = setTimeout(() => {
            router.push('/');
        }, 5000);

        return () => clearTimeout(timer);
    }, [router]);

    return (
        <div className="flex min-h-dvh w-full flex-col items-center justify-center bg-muted/50 p-4 text-center">
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3 }}
                className="w-full max-w-md"
            >
                <Card className="p-6">
                    <CardHeader className="p-0">
                        <CardTitle className="text-2xl">Session Ended</CardTitle>
                        <CardDescription className="text-base mt-2">
                            The host has ended the session. Thank you for your participation!
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="mt-6 p-0">
                        <p className="text-sm text-muted-foreground">
                            You will be redirected to the home page shortly.
                        </p>
                        <Button variant="ghost" onClick={() => router.push('/')} className="mt-4">
                            <Home className="mr-2 h-4 w-4" /> Go Home Now
                        </Button>
                    </CardContent>
                </Card>
            </motion.div>
        </div>
    );
}

export default function JudgePage() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId;
  const { firestore } = useFirebase();
  const { user: judgeUser, isUserLoading: isAuthLoading } = useUser();
  const { toast } = useToast();
  
  const [score, setScore] = useState(10);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [hasVotedLocally, setHasVotedLocally] = useState(false);
  const [localVote, setLocalVote] = useState<number | null>(null);
  const isMounted = useRef(true);

  const roomRef = useMemoFirebase(() => firestore ? doc(firestore, 'rooms', roomId) : null, [firestore, roomId]);
  const { data: room, isLoading: isRoomLoading } = useDoc<Room>(roomRef);

  const performanceRef = useMemoFirebase(() => {
    if (!firestore || !room?.currentPerformerId) return null;
    return doc(firestore, 'rooms', roomId, 'performances', room.currentPerformerId);
  }, [firestore, roomId, room?.currentPerformerId]);
  const { data: performance, isLoading: isPerfLoading } = useDoc<Performance>(performanceRef);

  const participantsQuery = useMemoFirebase(() => firestore ? collection(firestore, 'rooms', roomId, 'participants') : null, [firestore, roomId]);
  const { data: participants, isLoading: areParticipantsLoading } = useCollection<Participant>(participantsQuery);
  
  const performancesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'rooms', roomId, 'performances'), orderBy('totalScore', 'desc'));
  }, [firestore, roomId]);
  const { data: allPerformances, isLoading: areAllPerformancesLoading } = useCollection<Performance>(performancesQuery);

  const reportsQuery = useMemoFirebase(() => {
    if (!firestore || !roomId) return null;
    return query(collection(firestore, 'rooms', roomId, 'reports'), orderBy('createdAt', 'desc'));
  }, [firestore, roomId]);
  const { data: reports, isLoading: reportsLoading } = useCollection<IssueReport>(reportsQuery);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    setScore(10);
    setHasVotedLocally(false);
    setLocalVote(null);
  }, [performance?.id]);

  useEffect(() => {
    if (performance?.status === 'performing' && performance.startedAt) {
        const intervalId = setInterval(() => {
            const startTime = (performance.startedAt as Timestamp).toMillis();
            const now = Date.now();
            const elapsed = now - startTime;
            const timeLeft = Math.max(0, 300 - Math.floor(elapsed / 1000));
            setCountdown(timeLeft);

            if (timeLeft === 0) {
                clearInterval(intervalId);
            }
        }, 1000);

        const startTime = (performance.startedAt as Timestamp).toMillis();
        const now = Date.now();
        const elapsed = now - startTime;
        const timeLeft = Math.max(0, 300 - Math.floor(elapsed / 1000));
        setCountdown(timeLeft);

        return () => clearInterval(intervalId);
    } else {
        setCountdown(null);
    }
  }, [performance]);


  const totalJudges = participants?.filter(p => p.role === 'judge').length ?? 0;
  const hasVoted = !!(judgeUser && performance?.voters && performance.voters[judgeUser.uid] !== undefined);
  const isLoading = isAuthLoading || isRoomLoading || isPerfLoading || areParticipantsLoading || areAllPerformancesLoading;

  const handleSubmitScore = () => {
    if (!judgeUser || !performanceRef || !firestore) {
      return;
    }
    if (hasVoted || hasVotedLocally) {
      toast({ title: 'Already Voted', description: 'You have already submitted a score for this performer.', variant: 'default'});
      return;
    }
    if (countdown !== null && countdown <= 0) {
      toast({ title: 'Time is up!', description: 'You can no longer submit a score.', variant: 'destructive'});
      return;
    }
    
    setLocalVote(score);
    setHasVotedLocally(true);
    
    runTransaction(firestore, async (transaction) => {
        const perfDoc = await transaction.get(performanceRef);
        if (!perfDoc.exists()) {
            throw new Error("Performance not found. The host may have changed it.");
        }

        const currentVoters = perfDoc.data().voters || {};
        
        if (currentVoters[judgeUser.uid] !== undefined) {
            return;
        }

        transaction.update(performanceRef, {
            [`voters.${judgeUser.uid}`]: score,
            voteCount: increment(1),
            totalScore: increment(score),
        });
    }).catch((error: any) => {
        console.error("Vote submission transaction failed:", error);
        toast({ title: 'Submission Failed', description: error.message, variant: 'destructive'});
        if(isMounted.current) {
            setHasVotedLocally(false);
            setLocalVote(null);
        }
    });
  };
  
  if (isLoading) {
    return <JudgePageSkeleton />;
  }
  
  if (room?.status === 'ended') {
    return <SessionEndedScreen />;
  }

  const showSlider = performance?.status === 'performing' && !hasVoted && !hasVotedLocally;

  const formatCountdown = (seconds: number | null) => {
    if (seconds === null) return '00:00';
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  }

  let displayTotalScore = performance?.totalScore;
  let displayVoteCount = performance?.voteCount;

  if (hasVotedLocally && !hasVoted && localVote !== null) {
      displayTotalScore = (performance?.totalScore ?? 0) + localVote;
      displayVoteCount = (performance?.voteCount ?? 0) + 1;
  }

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-muted/50 pb-24">
        <JudgeHeader
          roomId={roomId}
          roomTitle={room?.title}
          onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
          onOpenParticipants={() => setIsParticipantsOpen(true)}
        />
        <main className="flex-grow flex w-full items-center justify-center p-4">
            {showSlider ? (
              <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                  className="w-full max-w-md"
                >
                  <Card>
                    <CardHeader className="text-center">
                      <CardTitle className="text-2xl">Judge Panel</CardTitle>
                      <CardDescription className="text-base">
                        You are judging: <span className="font-bold text-primary">{performance?.performerName ?? '...'}</span>
                      </CardDescription>
                      {countdown !== null && (
                        <div className="pt-2">
                          <p className="text-sm font-medium text-muted-foreground">Time Remaining</p>
                          <p className="text-4xl font-bold font-mono text-destructive tabular-nums">{formatCountdown(countdown)}</p>
                        </div>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-8">
                      <div className="space-y-4">
                        <div className="text-center">
                          <p className="text-6xl sm:text-7xl font-bold text-primary">{score}</p>
                          <p className="text-sm text-muted-foreground">Adjust the slider to score</p>
                        </div>
                        <Slider
                          value={[score]}
                          onValueChange={(val) => setScore(val[0])}
                          max={20}
                          step={1}
                          disabled={hasVoted || hasVotedLocally || (countdown !== null && countdown <= 0)}
                        />
                      </div>
                      <Button
                        onClick={handleSubmitScore}
                        disabled={hasVoted || hasVotedLocally || (countdown !== null && countdown <= 0)}
                        className="w-full"
                        size="lg"
                      >
                        Submit Score
                      </Button>
                    </CardContent>
                  </Card>
                </motion.div>
            ) : (
              <WaitingScreen 
                  performerName={performance?.performerName ?? null}
                  totalScore={displayTotalScore}
                  voteCount={displayVoteCount}
                  totalJudges={totalJudges}
                  hasVoted={hasVoted || hasVotedLocally}
                  performanceStatus={performance?.status}
              />
            )}
        </main>
        
        <Sheet open={isLeaderboardOpen} onOpenChange={setIsLeaderboardOpen}>
            <SheetContent side="bottom" className="h-4/5 flex flex-col p-0">
                  <SheetHeader className="p-4 border-b">
                    <SheetTitle>Leaderboard</SheetTitle>
                    <SheetDescription>Ranking of all completed performances.</SheetDescription>
                </SheetHeader>
                <div className="flex-grow overflow-hidden">
                    <LeaderboardPanel performances={allPerformances} isLoading={areAllPerformancesLoading} isSheet />
                </div>
            </SheetContent>
        </Sheet>
        <Sheet open={isParticipantsOpen} onOpenChange={setIsParticipantsOpen}>
            <SheetContent side="bottom" className="h-4/5 flex flex-col p-0">
                <SheetHeader className="p-4 border-b">
                    <SheetTitle>Participants</SheetTitle>
                    <SheetDescription>
                        {`List of all participants in the room.`}
                    </SheetDescription>
                </SheetHeader>
                <div className="flex-grow overflow-hidden">
                    <JudgeParticipantsList 
                      participants={participants} 
                      isLoading={areParticipantsLoading} 
                      reports={reports ?? []}
                    />
                </div>
            </SheetContent>
        </Sheet>
        <footer className="fixed bottom-0 left-0 right-0 z-10 border-t bg-background/95 p-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <div className="container mx-auto flex max-w-md items-center justify-between">
                <Button variant="outline" onClick={() => setIsLeaderboardOpen(true)}>
                    <Trophy className="mr-2 h-4 w-4" />
                    Leaderboard
                </Button>
                <Button variant="outline" onClick={() => setIsParticipantsOpen(true)}>
                    <Users className="mr-2 h-4 w-4" />
                    Judges ({totalJudges})
                </Button>
            </div>
        </footer>
    </div>
  );
}