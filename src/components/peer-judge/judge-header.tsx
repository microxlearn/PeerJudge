
'use client';

import Link from 'next/link';
import {
  Menu,
  Home,
  Users,
  Trophy,
  LogOut,
  Circle,
  Info,
  BadgeCheck,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from '@/components/ui/sheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useUser, useDoc, useCollection, useMemoFirebase, useFirebase } from '@/firebase';
import { type Participant } from '@/lib/types';
import { doc, collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Skeleton } from '../ui/skeleton';
import JoinInfoPanel from './join-instructions';
import ReportIssueDialog from './report-issue-dialog';

interface JudgeHeaderProps {
  roomId: string;
  roomTitle?: string;
  onOpenLeaderboard: () => void;
  onOpenParticipants: () => void;
}

export default function JudgeHeader({ roomId, roomTitle, onOpenLeaderboard, onOpenParticipants }: JudgeHeaderProps) {
  const { firestore } = useFirebase();
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [joinUrl, setJoinUrl] = useState('');

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/join?room=${roomId}`);
  }, [roomId]);

  const participantRef = useMemoFirebase(
    () => (firestore && user ? doc(firestore, 'rooms', roomId, 'participants', user.uid) : null),
    [firestore, user, roomId]
  );
  const { data: participant, isLoading: isParticipantLoading } = useDoc<Participant>(participantRef);
  
  const participantsQuery = useMemoFirebase(
    () => (firestore ? collection(firestore, 'rooms', roomId, 'participants') : null),
    [firestore, roomId]
  );
  const { data: participants, isLoading: areParticipantsLoading } = useCollection<Participant>(participantsQuery);
  const host = participants?.find(p => p.role === 'host');
  
  const isLoading = isUserLoading || isParticipantLoading || areParticipantsLoading;

  const handleExit = () => {
    setIsSidebarOpen(false);
    router.push('/');
  };

  const ModalContent = <JoinInfoPanel roomId={roomId} joinUrl={joinUrl} hostName={host?.name} roomTitle={roomTitle} />;

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex items-center gap-2">
        <Sheet open={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <Menu />
              <span className="sr-only">Open Menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[85vw] max-w-xs p-0">
             <SheetHeader className="p-4 border-b text-left">
                <SheetTitle className="flex flex-col">
                     <span className="text-lg font-bold uppercase tracking-wide text-primary leading-tight sm:text-xl">
                        PEER JUDGE
                    </span>
                    <span className="text-[10px] text-muted-foreground sm:text-[11px]">
                        by MicroX
                    </span>
                </SheetTitle>
            </SheetHeader>
            <div className="p-4 space-y-4">
                <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Room Code</p>
                    <p className="font-mono text-2xl font-bold tracking-widest text-primary">{roomId}</p>
                </div>
                 <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">Your Role</p>
                    <Badge variant="secondary" className="capitalize text-base">Judge</Badge>
                </div>
            </div>
            <Separator />
            <nav className="p-4 flex flex-col gap-2">
                 <SheetClose asChild>
                    <Button variant="ghost" className="justify-start text-lg h-12" onClick={onOpenLeaderboard}>
                        <Trophy className="mr-3" /> Leaderboard
                    </Button>
                 </SheetClose>
                 <SheetClose asChild>
                    <Button variant="ghost" className="justify-start text-lg h-12" onClick={onOpenParticipants}>
                        <Users className="mr-3" /> Participants
                    </Button>
                 </SheetClose>
                 <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
                    <DialogTrigger asChild>
                        <Button variant="ghost" className="justify-start text-lg h-12">
                            <Info className="mr-3" /> Room Info
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        {ModalContent}
                    </DialogContent>
                 </Dialog>
                  <SheetClose asChild>
                    <Button variant="ghost" className="justify-start text-lg h-12" asChild>
                        <Link href="/"><Home className="mr-3" /> Home</Link>
                    </Button>
                 </SheetClose>
                 <Separator />
                 <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button variant="ghost" className="justify-start text-lg h-12 text-destructive hover:text-destructive hover:bg-destructive/10">
                            <LogOut className="mr-3" /> Exit Room
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>Are you sure you want to exit?</AlertDialogTitle>
                            <AlertDialogDescription>
                                You can rejoin the room later using the same room code as long as the session is active.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleExit}>Exit</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </nav>
          </SheetContent>
        </Sheet>
        
        <Link href="/" className="flex flex-col">
            <span className="text-lg font-bold uppercase tracking-wide text-primary leading-tight sm:text-xl">
                PEER JUDGE
            </span>
            <span className="text-[10px] text-muted-foreground sm:text-[11px]">
                by MicroX
            </span>
        </Link>
      </div>

      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden md:block">
        {roomTitle && (
            <h1 className="truncate text-base font-semibold text-foreground" title={roomTitle}>{roomTitle}</h1>
        )}
      </div>
      
      <div className="flex items-center gap-2">
        <Dialog open={isReportOpen} onOpenChange={setIsReportOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive">
              <AlertTriangle className="mr-1.5 h-4 w-4" />
              <span className="hidden sm:inline">Report Issue</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            {participant && (
              <ReportIssueDialog
                roomId={roomId}
                judgeName={participant.name}
                judgeId={user?.uid || ''}
                onSuccess={() => setIsReportOpen(false)}
              />
            )}
          </DialogContent>
        </Dialog>

        {isLoading ? (
            <Skeleton className="h-7 w-32 rounded-md" />
        ) : (
            <div className="flex items-center gap-2 text-right">
                <div className="hidden sm:flex flex-col">
                     <div className="flex items-center justify-end gap-1">
                        <span className="font-semibold text-sm leading-tight">{participant?.name}</span>
                        {participant?.name === 'MICROX(admin)' && <BadgeCheck className="h-4 w-4 text-blue-500" />}
                     </div>
                     <span className="text-xs text-muted-foreground leading-tight">Judge</span>
                </div>
                 <Circle className="h-2.5 w-2.5 fill-current text-green-500" />
            </div>
        )}
      </div>
    </header>
  );
}
