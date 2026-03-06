'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { type Participant, type Performance, type PerformerStatus, type Room, type IssueReport } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

import AdminHeader from './admin-header';
import ParticipantsPanel from './participants-panel';
import PerformerControl from './performer-control';
import ScoresPanel from './scores-panel';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { useCollection, useDoc, useMemoFirebase, useUser, useFirestore } from '@/firebase';
import {
  collection,
  query,
  doc,
  deleteDoc,
  updateDoc,
  writeBatch,
  serverTimestamp,
  orderBy,
  FieldValue,
  Timestamp,
  getDocs,
} from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Skeleton } from '../ui/skeleton';
import { Button } from '../ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import LeaderboardPanel from './leaderboard-panel';
import { useRouter } from 'next/navigation';
import { exportLeaderboardToExcel, exportLeaderboardToPdf, exportVotesToExcel, exportVotesToPdf } from '@/lib/export';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';

interface AdminDashboardProps {
  roomId: string;
}

export default function AdminDashboard({ roomId }: AdminDashboardProps) {
  const [isClient, setIsClient] = useState(false);
  useEffect(() => {
    setIsClient(true);
  }, []);

  const { toast } = useToast();
  const firestore = useFirestore();
  const { user: adminUser, isUserLoading: isAuthLoading } = useUser();
  const router = useRouter();
  const [isEnding, setIsEnding] = useState(false);
  const [fullScreenPanel, setFullScreenPanel] = useState<'scores' | 'leaderboard' | null>(null);
  
  // --- Real-time data listeners ---
  const roomRef = useMemoFirebase(() => firestore ? doc(firestore, 'rooms', roomId) : null, [firestore, roomId]);
  const { data: room, isLoading: isRoomLoading } = useDoc<Room>(roomRef);

  const participantsQuery = useMemoFirebase(() => {
    if (!firestore || !roomId) return null;
    return query(collection(firestore, 'rooms', roomId, 'participants'));
  }, [firestore, roomId]);
  const { data: participants, isLoading: participantsLoading } = useCollection<Participant>(participantsQuery);
  
  const performancesQuery = useMemoFirebase(() => {
    if (!firestore || !roomId) return null;
    return query(collection(firestore, 'rooms', roomId, 'performances'), orderBy('createdAt', 'desc'));
  }, [firestore, roomId]);
  const { data: performances, isLoading: performancesLoading } = useCollection<Performance>(performancesQuery);

  const reportsQuery = useMemoFirebase(() => {
    if (!firestore || !roomId) return null;
    return query(collection(firestore, 'rooms', roomId, 'reports'), orderBy('createdAt', 'desc'));
  }, [firestore, roomId]);
  const { data: reports, isLoading: reportsLoading } = useCollection<IssueReport>(reportsQuery);

  const [isSheetOpen, setSheetOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState('participants');

  // --- Report Notification Effect ---
  const lastReportCountRef = useRef(0);
  useEffect(() => {
    if (reports && reports.length > lastReportCountRef.current) {
      const latestReport = reports[0];
      if (latestReport) {
        toast({
          title: 'New Issue Reported',
          description: `${latestReport.judgeName} reported a problem.`,
          duration: 2000,
        });
      }
    }
    lastReportCountRef.current = reports?.length ?? 0;
  }, [reports, toast]);


  // --- Derived State ---
  const isLoading = isAuthLoading || participantsLoading || isRoomLoading || performancesLoading;
  const currentPerformance = performances?.find(p => p.id === room?.currentPerformerId);
  const host = participants?.find(p => p.id === adminUser?.uid);
  const judges = participants?.filter((p) => p.role === 'judge') ?? [];
  const onlineJudges = judges.filter(p => p.status === 'online');
  const finishedPerformances = performances?.filter(p => p.status === 'finished') ?? [];
  const disableControls = room?.status === 'ended';

  // --- Firestore Actions ---
  const handleKickParticipant = (participantId: string) => {
    if (!firestore || !roomId) return;
    const participantRef = doc(firestore, 'rooms', roomId, 'participants', participantId);
    deleteDoc(participantRef)
      .then(() => {
        toast({
          title: 'Participant Kicked',
          description: 'The participant has been removed from the room.',
        });
      })
      .catch((err) => {
        const contextualError = new FirestorePermissionError({ path: participantRef.path, operation: 'delete' });
        errorEmitter.emit('permission-error', contextualError);
        toast({
          title: 'Error',
          description: 'Could not kick participant. You may not have permission.',
          variant: 'destructive',
        });
      });
  };

  const handleClearAllReports = async () => {
    if (!firestore || !roomId || !reports || reports.length === 0) return;
    
    const batch = writeBatch(firestore);
    reports.forEach(report => {
      const reportRef = doc(firestore, 'rooms', roomId, 'reports', report.id);
      batch.delete(reportRef);
    });

    try {
      await batch.commit();
      toast({
        title: 'Reports Cleared',
        description: 'All issue reports have been removed.',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Could not clear reports.',
        variant: 'destructive',
      });
    }
  };
  
  const handleSetPerformanceStatus = useCallback((status: PerformerStatus) => {
      if (!currentPerformance || !firestore || !roomId) return;
      const performanceRef = doc(firestore, 'rooms', roomId, 'performances', currentPerformance.id);
      const updateData: { status: PerformerStatus, startedAt?: FieldValue } = { status };
      if (status === 'performing') {
          updateData.startedAt = serverTimestamp();
      }
      updateDoc(performanceRef, updateData);
  }, [currentPerformance, firestore, roomId]);

  useEffect(() => {
    if (currentPerformance?.status === 'performing' && currentPerformance.startedAt) {
      const startTime = (currentPerformance.startedAt as Timestamp).toMillis();
      const remainingTime = (startTime + 300000) - Date.now();

      if (remainingTime > 0) {
        const timerId = setTimeout(() => {
          handleSetPerformanceStatus('finished');
        }, remainingTime);
        return () => clearTimeout(timerId);
      } else if (currentPerformance.status !== 'finished') {
        handleSetPerformanceStatus('finished');
      }
    }
  }, [currentPerformance, handleSetPerformanceStatus]);


  const handleSetActivePerformer = (name: string) => {
    const trimmedName = name.trim();
    if (!firestore || !roomId || !roomRef) return;

    if (!trimmedName) {
        if (currentPerformance) {
            const performanceRef = doc(firestore, 'rooms', roomId, 'performances', currentPerformance.id);
            updateDoc(performanceRef, { status: 'finished' });
        }
        return;
    }
    
    const newPerformanceRef = doc(collection(firestore, 'rooms', roomId, 'performances'));
    const newPerformanceData: Omit<Performance, 'id'> = {
        performerName: trimmedName,
        voters: {},
        totalScore: 0,
        voteCount: 0,
        status: 'waiting',
        createdAt: serverTimestamp(),
    };

    const batch = writeBatch(firestore);
    batch.set(newPerformanceRef, newPerformanceData);
    batch.update(roomRef, { currentPerformerId: newPerformanceRef.id });

    batch.commit()
        .then(() => {
            toast({
                title: 'Performer Set',
                description: `${trimmedName} is now the active performer.`,
            });
        })
        .catch(err => {
            toast({ title: 'Error', description: 'Could not set performer.', variant: 'destructive' });
            console.error(err);
        });
  };

  const handleEndSession = async () => {
    if (!roomRef || !firestore || !host) return;
    setIsEnding(true);
    try {
      const recentRoom = {
        roomId: roomId,
        role: 'host' as const,
        name: host.name,
        joinedAt: new Date().toISOString(),
      };
      localStorage.setItem('recentRoom', JSON.stringify(recentRoom));

      await updateDoc(roomRef, { status: 'ended' });
      
      toast({
        title: 'Session Ended',
        description: 'The room is now closed. You can export the final results.',
      });

    } catch (error: any) {
      toast({
        title: 'Error Ending Session',
        description: error.message || 'Could not end the session.',
        variant: 'destructive',
      });
      const contextualError = new FirestorePermissionError({
        path: roomRef.path,
        operation: 'update',
        requestResourceData: { status: 'ended' },
      });
      errorEmitter.emit('permission-error', contextualError);
    } finally {
      setIsEnding(false);
    }
  };

  const handleExport = async (format: 'excel' | 'pdf', type: 'leaderboard' | 'votes') => {
    if (!performances || performances.length === 0) {
      toast({
        title: 'No Data to Export',
        description: 'There are no finished performances to export yet.',
        variant: 'default',
      });
      return;
    }
     if (!participants) {
      toast({
        title: 'Participants not loaded',
        description: 'Please wait for participants to load before exporting.',
        variant: 'default',
      });
      return;
    }

    const roomTitle = room?.title || '';
    const hostName = host?.name || 'N/A';

    try {
        if (type === 'leaderboard') {
            const dataToExport = performances.filter(p => p.status === 'finished' && p.voteCount > 0);
            if (dataToExport.length === 0) {
                toast({ title: 'No Results', description: 'No performances have been completed and voted on.' });
                return;
            }
            if (format === 'excel') {
                exportLeaderboardToExcel(performances, participants, roomId, roomTitle, hostName);
            } else {
                await exportLeaderboardToPdf(dataToExport, participants, roomId, roomTitle, hostName);
            }
        } else { // 'votes'
             if (participants.length === 0) {
                toast({ title: 'No Participants', description: 'There are no participants to create a vote matrix.' });
                return;
            }
            if (format === 'excel') {
                exportVotesToExcel(performances, participants, roomId, roomTitle, hostName);
            } else {
                await exportVotesToPdf(performances, participants, roomId, roomTitle, hostName);
            }
        }
    } catch (error: any) {
      console.error('Export failed:', error);
      toast({
        title: 'Export Failed',
        description: error.message || 'An unexpected error occurred during the export.',
        variant: 'destructive',
      });
    }
  };

  if (!isClient || isLoading) {
    return (
      <div className="flex min-h-dvh flex-col bg-muted/40">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <Skeleton className="h-8 w-40" />
          <div className="flex items-center gap-3">
             <Skeleton className="h-9 w-24 hidden sm:block" />
             <Skeleton className="h-9 w-24 sm:hidden" />
             <Skeleton className="h-10 w-28" />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">
           <div className="mb-4 md:mb-6"><Skeleton className="h-24 w-full" /></div>
          <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-3 xl:grid-cols-4">
            <div className="lg:col-span-2 xl:col-span-3 grid grid-cols-1 gap-4 md:gap-6">
              <div className="grid grid-cols-1 gap-4 md:gap-6 xl:grid-cols-2">
                  <Skeleton className="h-[480px] w-full rounded-lg" />
                  <Skeleton className="h-[480px] w-full rounded-lg" />
              </div>
            </div>
            <div className="hidden lg:block lg:col-span-1">
              <Skeleton className="h-full min-h-[580px] w-full rounded-lg" />
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-muted/40">
      <AdminHeader
        roomId={roomId}
        hostName={host?.name ?? 'Host'}
        sessionStatus={room?.status ?? 'live'}
        roomTitle={room?.title}
        judgesCount={onlineJudges.length}
        reports={reports ?? []}
        isReportsLoading={reportsLoading}
        onOpenParticipants={() => { setMobileTab('participants'); setSheetOpen(true); }}
        onEndSession={handleEndSession}
        onClearAllReports={handleClearAllReports}
        onExportExcel={() => handleExport('excel', 'leaderboard')}
        onExportPdf={() => handleExport('pdf', 'leaderboard')}
        onExportVotesExcel={() => handleExport('excel', 'votes')}
        onExportVotesPdf={() => handleExport('pdf', 'votes')}
        isEnding={isEnding}
      />
      <main className="flex-1 p-4 md:p-6">
        <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-3 xl:grid-cols-4">
          
          <div className="lg:col-span-2 xl:col-span-3 grid grid-cols-1 gap-4 md:gap-6">
              <div className="grid grid-cols-1 gap-4 md:gap-6 xl:grid-cols-2">
                <div className="xl:col-span-1">
                    <PerformerControl 
                        onSetPerformanceStatus={handleSetPerformanceStatus}
                        onSetActivePerformer={handleSetActivePerformer}
                        currentPerformance={currentPerformance}
                        totalJudges={judges.length}
                        disabled={disableControls}
                    />
                </div>
                <div className="xl:col-span-1">
                    <ScoresPanel 
                        performance={currentPerformance}
                        totalJudges={judges.length}
                        onFullScreen={() => setFullScreenPanel('scores')}
                        participants={participants}
                    />
                </div>
              </div>
          </div>

          <div className="hidden lg:flex flex-col lg:col-span-1 xl:col-span-1 overflow-hidden">
            <Tabs defaultValue="participants" className="flex flex-col flex-grow">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="participants">Participants</TabsTrigger>
                <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
              </TabsList>
              <TabsContent value="participants" className="flex-grow mt-2 overflow-hidden">
                <ParticipantsPanel
                  participants={participants ?? []}
                  onKick={handleKickParticipant}
                  isLoading={isLoading}
                  reports={reports ?? []}
                />
              </TabsContent>
              <TabsContent value="leaderboard" className="flex-grow mt-2 overflow-hidden">
                  <LeaderboardPanel 
                    performances={performances} 
                    isLoading={performancesLoading}
                    onFullScreen={() => setFullScreenPanel('leaderboard')}
                  />
              </TabsContent>
            </Tabs>
          </div>
        </div>

         <div className="lg:hidden mt-4 grid grid-cols-2 gap-2">
            <Button variant="outline" className="w-full" onClick={() => { setMobileTab('participants'); setSheetOpen(true); }}>
                Participants ({onlineJudges.length})
            </Button>
            <Button variant="outline" className="w-full" onClick={() => { setMobileTab('leaderboard'); setSheetOpen(true); }}>
                Leaderboard ({finishedPerformances.length})
            </Button>
         </div>

      </main>
      <div className="lg:hidden">
        <Sheet open={isSheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent side="bottom" className="h-4/5 flex flex-col p-0">
               <Tabs value={mobileTab} onValueChange={setMobileTab} className="flex flex-col h-full">
                <SheetHeader className="p-4 border-b">
                  <SheetTitle className="sr-only">Mobile Panels</SheetTitle>
                  <SheetDescription className="sr-only">Switch between Participants and Leaderboard views.</SheetDescription>
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="participants">Participants</TabsTrigger>
                    <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
                  </TabsList>
                </SheetHeader>
                <TabsContent value="participants" className="flex-grow overflow-hidden">
                    <ParticipantsPanel 
                      participants={participants ?? []} 
                      onKick={handleKickParticipant}
                      isLoading={isLoading}
                      isSheet
                      reports={reports ?? []}
                    />
                </TabsContent>
                <TabsContent value="leaderboard" className="flex-grow overflow-hidden">
                  <LeaderboardPanel performances={performances} isLoading={performancesLoading} isSheet />
                </TabsContent>
              </Tabs>
            </SheetContent>
        </Sheet>
      </div>
      <Dialog open={!!fullScreenPanel} onOpenChange={(isOpen) => !isOpen && setFullScreenPanel(null)}>
        <DialogContent className="max-w-5xl w-full h-[90vh] flex flex-col p-0 sm:rounded-lg">
            <DialogTitle className="sr-only">
              {fullScreenPanel === 'scores' 
                ? `Score Intelligence for ${currentPerformance?.performerName || 'current performer'}`
                : 'Leaderboard'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {fullScreenPanel === 'scores' ? 'Real-time analytics of the performance.' : 'Ranking of all completed performances.'}
            </DialogDescription>
            
            {fullScreenPanel === 'scores' && (
              <div className="p-4 border-b text-center">
                <h3 className="text-xl font-semibold">Score Intelligence</h3>
                {currentPerformance?.performerName && (
                  <p className="text-sm text-muted-foreground">
                    Performer: <span className="font-bold text-primary">{currentPerformance.performerName}</span>
                  </p>
                )}
              </div>
            )}
            
            {fullScreenPanel === 'leaderboard' && (
              <div className="p-4 border-b text-center">
                <h3 className="text-xl font-semibold">Leaderboard</h3>
                <p className="text-sm text-muted-foreground">Ranking of all completed performances.</p>
              </div>
            )}

            <div className="flex-grow overflow-y-auto">
              {fullScreenPanel === 'scores' && (
                  <ScoresPanel 
                      performance={currentPerformance}
                      totalJudges={judges.length}
                      isFullScreen={true}
                      participants={participants}
                  />
              )}
              {fullScreenPanel === 'leaderboard' && (
                  <LeaderboardPanel 
                      performances={performances} 
                      isLoading={performancesLoading}
                      isFullScreen={true}
                  />
              )}
            </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
