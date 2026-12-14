import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { prisma } from '@/lib/prisma';
import { PartyPopper } from 'lucide-react';
import PageShell from '@/components/PageShell';
import ProfileForm from './ProfileForm';
import TransactionHistory from './TransactionHistory';
import { getUserBadges } from '@/lib/badges';
import BadgeList from '@/components/BadgeList';
import MyBalance from '@/components/MyBalance';
import PageHero from '@/components/PageHero';
import { ListSkeleton } from '@/components/Skeletons';
import PrivacySection from './PrivacySection';
import CertificatesSection from './CertificatesSection';
import { computeCertificateSnapshot } from '@/lib/certificates';
import { getDeletionBlockers } from '@/lib/account-deletion';
import { availableTodayLabel } from '@/lib/available-today';
import AvailableTodayCard from './AvailableTodayCard';
import ServiceSuggestionsCard from './ServiceSuggestionsCard';
import TelegramCard from './TelegramCard';
import { isTelegramSimulated, telegramBotUsername } from '@/lib/telegram';

async function ProfileContent({
    searchParams,
}: {
    searchParams: Promise<{ saved?: string; error?: string; welcome?: string; certificado?: string; nuevo?: string }>;
}) {
    await connection();
    const { saved, error, welcome, certificado, nuevo } = await searchParams;

    const supabase = await createClient();
    const {
        data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
        redirect('/login');
    }

    const [dbUser, universities, transactions, badges, deletionBlockers, certSnapshot, certificates, activeServices] = await Promise.all([
        prisma.user.findUnique({
            where: { id: authUser.id },
            select: {
                email: true,
                name: true,
                bio: true,
                universityId: true,
                campusCenterId: true,
                universityOrArea: true,
                availableHours: true,
                availableTodayUntil: true,
                telegramChatId: true,
                telegramNotifyEvents: true,
                telegramWeeklyDigest: true,
                telegramQuietStartHour: true,
                telegramQuietEndHour: true,
            },
        }),
        prisma.university.findMany({
            select: {
                id: true,
                name: true,
                acronym: true,
            },
            orderBy: { name: 'asc' },
        }),
        prisma.transaction.findMany({
            where: { userId: authUser.id },
            select: {
                id: true,
                amount: true,
                type: true,
                description: true,
                createdAt: true,
                exchangeId: true,
                counterpart: { select: { id: true, name: true } },
            },
            orderBy: { createdAt: 'desc' },
        }),
        getUserBadges(authUser.id),
        getDeletionBlockers(authUser.id),
        computeCertificateSnapshot(authUser.id),
        prisma.competencyCertificate.findMany({
            where: { userId: authUser.id },
            orderBy: { issuedAt: 'desc' },
            select: { id: true, verificationCode: true, issuedAt: true, totalHoursProvided: true },
        }),
        prisma.service.count({ where: { providerId: authUser.id, status: 'ACTIVE' } }),
    ]);

    if (!dbUser) {
        redirect('/login');
    }

    const initialCenters = dbUser.universityId
        ? await prisma.campusCenter.findMany({
            where: { universityId: dbUser.universityId },
            select: {
                id: true,
                name: true,
                centerType: true,
                municipality: true,
            },
            orderBy: { name: 'asc' },
        })
        : [];

    return (
        <div className="space-y-6">
            {welcome === '1' && (
                <div className="flex items-start gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">
                    <PartyPopper aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
                    <p><strong>¡Bienvenido a ChronoShare!</strong> Ya tienes <strong>5 horas</strong> en tu cuenta. Completa tu universidad y centro para conectar con estudiantes de tu campus.</p>
                </div>
            )}

            <AvailableTodayCard untilLabel={availableTodayLabel(dbUser.availableTodayUntil)} />

            <ServiceSuggestionsCard hasActiveServices={activeServices > 0} />

            {/* Dos columnas en escritorio (Hito 5, G-12): datos e insignias a
                la izquierda; avisos, pasaporte e historial a la derecha */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <div className="space-y-6 min-w-0">
                    {/* La key reinicia el formulario si cambian universidad o centro tras guardar */}
                    <ProfileForm
                        key={`${dbUser.universityId ?? ''}-${dbUser.campusCenterId ?? ''}`}
                        profile={{
                            email: dbUser.email,
                            name: dbUser.name,
                            bio: dbUser.bio || '',
                            universityId: dbUser.universityId || '',
                            campusCenterId: dbUser.campusCenterId || '',
                            universityOrArea: !dbUser.universityId ? dbUser.universityOrArea || '' : '',
                        }}
                        universities={universities}
                        initialCenters={initialCenters}
                        saved={saved === '1'}
                        errorMessage={error}
                    />

                    <section className="bg-white rounded-3xl border border-line p-6 sm:p-8 shadow-card space-y-4">
                        <div>
                            <h2 className="text-lg font-bold tracking-tight text-ink">Mis insignias</h2>
                            <p className="text-sm text-slate-600 mt-0.5">
                                Se calculan automáticamente con tu actividad. Este es tu progreso hacia cada una.
                            </p>
                        </div>
                        <BadgeList badges={badges} mode="own" />
                    </section>
                </div>

                <div className="space-y-6 min-w-0">
                    <TelegramCard
                        available={telegramBotUsername() !== null}
                        simulated={isTelegramSimulated()}
                        linked={Boolean(dbUser.telegramChatId)}
                        notifyEvents={dbUser.telegramNotifyEvents}
                        weeklyDigest={dbUser.telegramWeeklyDigest}
                        quietStart={dbUser.telegramQuietStartHour}
                        quietEnd={dbUser.telegramQuietEndHour}
                    />

                    <CertificatesSection
                        hoursProvided={certSnapshot?.totalHoursProvided ?? 0}
                        sessions={(certSnapshot?.totalExchangesCount ?? 0) + (certSnapshot?.totalWorkshopsCount ?? 0)}
                        certificates={certificates.map((c) => ({ ...c, issuedAt: c.issuedAt.toISOString() }))}
                        justIssuedId={certificado}
                        justIssuedIsNew={nuevo !== '0'}
                    />

                    <TransactionHistory transactions={transactions} />
                </div>
            </div>

            <PrivacySection
                availableHours={dbUser.availableHours}
                activeExchanges={deletionBlockers.activeExchanges}
                upcomingWorkshops={deletionBlockers.upcomingWorkshops}
                isAdmin={deletionBlockers.isAdmin}
            />
        </div>
    );
}

export default function ProfilePage({
    searchParams,
}: {
    searchParams: Promise<{ saved?: string; error?: string; welcome?: string; certificado?: string; nuevo?: string }>;
}) {
    return (
        <PageShell width="list" className="space-y-6">
            <PageHero
                title="Mi perfil"
                description="Tu información pública, tu centro universitario, tus avisos y el historial de tus horas."
            >
                <MyBalance explainerId="profile" />
            </PageHero>

            <Suspense fallback={<ListSkeleton label="Cargando tu perfil…" rows={2} withTitle={false} />}>
                <ProfileContent searchParams={searchParams} />
            </Suspense>
        </PageShell>
    );
}