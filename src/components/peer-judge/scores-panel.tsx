'use client';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { type Performance, type Participant } from '@/lib/types';
import { Progress } from '@/components/ui/progress';
import { AlertCircle, Expand, User } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { ScrollArea } from '../ui/scroll-area';
import { Button } from '../ui/button';
import { cn } from '@/lib/utils';
import { useState, useEffect, useRef, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Badge } from '../ui/badge';

interface ScoresPanelProps {
    performance?: Performance;
    totalJudges: number;
    participants: (Participant & { id: string })[] | null;
    onFullScreen?: () => void;
    isFullScreen?: boolean;
}

export default function ScoresPanel({ performance, totalJudges, participants, onFullScreen, isFullScreen = false }: ScoresPanelProps) {
  const voters = performance?.voters ?? {};
  
  const totalScore = performance?.totalScore ?? 0;
  const votesCasted = performance?.voteCount ?? 0;
  const voteProgress = totalJudges > 0 ? (votesCasted / totalJudges) * 100 : 0;
  const averageScore = votesCasted > 0 ? totalScore / votesCasted : 0;

  const [displayedScore, setDisplayedScore] = useState(totalScore);
  const animationFrameRef = useRef<number>();
  const isInitialMount = useRef(true);

  const prevVotersRef = useRef<Record<string, number>>();
  const [recentVoters, setRecentVoters] = useState<{ judgeId: string; name: string }[]>([]);

  const participantsMap = useMemo(() => {
    if (!participants) return new Map<string, string>();
    return new Map(participants.map(p => [p.id, p.name]));
  }, [participants]);

  // Effect to add new voters
  useEffect(() => {
    const prevVoters = prevVotersRef.current ?? {};
    const currentVoters = performance?.voters ?? {};

    if (prevVoters === currentVoters) return;

    const newVoterIds = Object.keys(currentVoters).filter(id => !(id in prevVoters));

    if (newVoterIds.length > 0) {
        const newVotersWithNames = newVoterIds
            .map(id => ({ judgeId: id, name: participantsMap.get(id) || `Judge ${id.slice(0, 5)}...` }))
            .filter(v => v.name);
        
        setRecentVoters(currentList => {
            const combined = [...newVotersWithNames, ...currentList];
            const unique = Array.from(new Map(combined.map(item => [item.judgeId, item])).values());
            return unique.slice(0, 10);
        });
    }
    
    prevVotersRef.current = currentVoters;
  }, [performance?.voters, participantsMap]);

  // Effect to clear voters when performer changes
  useEffect(() => {
    setRecentVoters([]);
    prevVotersRef.current = {};
  }, [performance?.id]);

  useEffect(() => {
    if (isInitialMount.current) {
        isInitialMount.current = false;
        setDisplayedScore(totalScore);
        return;
    }

    const endValue = totalScore;
    const startValue = displayedScore;

    if (startValue === endValue) return;
    
    if (endValue < startValue) {
        setDisplayedScore(endValue);
        return;
    }

    const duration = 500;
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalScore]);


  const scoreDistribution = Object.values(voters).reduce((acc, score) => {
    const binName = String(Math.floor(score)); // Bin by integer score 0-20
    const existingBin = acc.find(b => b.name === binName);
    if (existingBin) {
      existingBin.count++;
    } else {
      acc.push({ name: binName, count: 1 });
    }
    return acc;
  }, [] as { name: string; count: number }[]).sort((a,b) => parseInt(a.name) - parseInt(b.name));

  const getConfidence = () => {
    if (voteProgress < 30) return { text: 'Low Confidence', color: 'text-red-500' };
    if (voteProgress < 70) return { text: 'Medium Confidence', color: 'text-yellow-500' };
    return { text: 'High Confidence', color: 'text-green-500' };
  }
  const confidence = getConfidence();
  
  const RecentVotersList = ({ isFullScreenList }: { isFullScreenList: boolean }) => (
    <div className={cn(isFullScreenList ? "mt-0" : "mt-4")}>
      <h4 className="text-sm font-medium mb-2">Recent Votes</h4>
      <ScrollArea className={cn(isFullScreenList ? "h-[calc(90vh-150px)]" : "h-48")}>
        <div className="space-y-2 pr-4 relative">
          <AnimatePresence initial={false}>
            {recentVoters.length > 0 ? (
              recentVoters.map((voter) => (
                <motion.div
                  key={voter.judgeId}
                  layout
                  initial={{ opacity: 0, y: -20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 30, transition: { duration: 0.2 } }}
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  className={cn(
                    "flex items-center gap-3 rounded-lg border bg-background shadow-sm",
                    isFullScreenList ? "p-3" : "p-2 text-sm"
                  )}
                >
                  <User className={cn("text-muted-foreground flex-shrink-0", isFullScreenList ? "h-5 w-5" : "h-4 w-4")} />
                  <span className="font-medium truncate" title={voter.name}>{voter.name}</span>
                  <Badge variant="outline" className={cn(
                      "ml-auto border-green-500/50 text-green-600 bg-green-500/10",
                      !isFullScreenList && "text-xs"
                  )}>Voted</Badge>
                </motion.div>
              ))
            ) : (
              <div className={cn(
                  "flex flex-col items-center justify-center h-full text-center text-muted-foreground p-4 border-2 border-dashed rounded-lg mt-2",
                   isFullScreenList ? "min-h-[240px]" : "min-h-[120px]"
              )}>
                <p className="font-semibold text-sm">Waiting for votes...</p>
                {!isFullScreenList && <p className="text-xs">Voters will appear here.</p>}
              </div>
            )}
          </AnimatePresence>
        </div>
      </ScrollArea>
    </div>
  );

  return (
    <Card className={cn("shadow-lg h-full", isFullScreen && "border-0 shadow-none rounded-none")}>
      {!isFullScreen && (
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="space-y-1.5">
              <CardTitle>Score Intelligence</CardTitle>
              <CardDescription>
                Real-time analytics of the performance.
              </CardDescription>
          </div>
          {onFullScreen && (
              <Button variant="ghost" size="icon" onClick={onFullScreen}>
                  <Expand className="h-5 w-5" />
              </Button>
          )}
        </CardHeader>
      )}
      <CardContent className={cn("space-y-4", isFullScreen && "p-6")}>
        <div className={cn("grid grid-cols-1 gap-6", isFullScreen && "xl:grid-cols-2")}>
            <div className="space-y-4">
                <div className="text-center space-y-1 p-4 rounded-lg bg-muted">
                    <p className="text-sm text-muted-foreground">Total Score</p>
                <p className="text-5xl sm:text-6xl font-bold text-primary tabular-nums">
                    {displayedScore}
                </p>
                </div>

                <div className="space-y-2">
                    <div className='flex justify-between items-baseline'>
                        <p className="text-sm font-medium">Judge Votes</p>
                        <p className={`text-sm font-bold ${confidence.color}`}>{confidence.text}</p>
                    </div>
                <Progress value={voteProgress} />
                <p className="text-sm text-muted-foreground text-right">{votesCasted} / {totalJudges} voted</p>
                </div>

                { votesCasted > 3 && averageScore < 8 && (
                    <Alert variant="destructive">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Low Average Score</AlertTitle>
                        <AlertDescription>
                            The average score is significantly low.
                        </AlertDescription>
                    </Alert>
                )}


                <div>
                <h4 className="text-sm font-medium mb-2">Score Distribution</h4>
                <div className="h-[120px] text-xs">
                    <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scoreDistribution} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" tick={{fontSize: 12}} />
                        <YAxis allowDecimals={false} />
                        <Tooltip
                        cursor={{ fill: 'hsl(var(--accent))' }}
                        contentStyle={{
                            background: 'hsl(var(--background))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: 'var(--radius)',
                        }}
                        />
                        <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                    </ResponsiveContainer>
                </div>
                </div>

                {!isFullScreen && <RecentVotersList isFullScreenList={false} />}
            </div>

            {isFullScreen && <RecentVotersList isFullScreenList={true} />}
        </div>
      </CardContent>
    </Card>
  );
}
