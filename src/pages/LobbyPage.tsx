import { ArrowRight, Eye, Grid3X3, Heart, Loader2, Palette, Plane, PlusCircle, Square, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { TrophyVisual } from '../components/TrophyVisual';
import { useLanguage } from '../context/LanguageContext';
import { useSocket } from '../context/SocketContext';

interface LobbyPageProps {
  trophyUrl: string | null;
}

export const LobbyPage: React.FC<LobbyPageProps> = ({ trophyUrl }) => {
  const { t } = useLanguage();
  const { nickname, createRoom, joinRoom } = useSocket();

  const [nameInput, setNameInput] = useState<string>(nickname);
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'create' | 'join' | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const codeParam = params.get('room');
    if (codeParam) {
      setRoomCodeInput(codeParam.toUpperCase().slice(0, 6));
    }
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setErrorMsg(t.nicknameRequired);
      return;
    }
    setErrorMsg(null);
    setSubmitting('create');
    const res = await createRoom(trimmed);
    setSubmitting(null);
    if (!res.ok) {
      setErrorMsg(res.error === 'TIMEOUT' ? t.errTimeout : t.errGeneric);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    const trimmedCode = roomCodeInput.trim().toUpperCase();
    if (!trimmedName) {
      setErrorMsg(t.nicknameRequired);
      return;
    }
    if (!trimmedCode) {
      setErrorMsg(t.errNotFound);
      return;
    }

    setErrorMsg(null);
    setSubmitting('join');
    const res = await joinRoom(trimmedCode, trimmedName);
    setSubmitting(null);
    if (!res.ok) {
      if (res.error === 'NOT_FOUND') setErrorMsg(t.errNotFound);
      else if (res.error === 'ROOM_FULL') setErrorMsg(t.errRoomFull);
      else setErrorMsg(res.error === 'TIMEOUT' ? t.errTimeout : t.errGeneric);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-4 sm:px-6 sm:pb-16 sm:pt-10">
      {/* Frosted Hero Header */}
      <section className="animate-rise flex flex-col items-start justify-between gap-6 rounded-3xl border border-white/85 bg-white/90 p-5 shadow-md backdrop-blur-md sm:flex-row sm:items-center sm:p-8">
        <div className="max-w-2xl">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#FFF2F4] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#EF223C]">
            <Heart className="h-3.5 w-3.5 fill-[#EF223C]" />
            <span>Couplay</span>
          </div>
          <h1 className="text-balance text-2xl font-extrabold tracking-tight text-[#111217] sm:text-4xl">
            {t.lobbyTitle}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#111217]/75 sm:text-base">
            {t.lobbySubtitle}
          </p>
        </div>

        <div className="hidden sm:block shrink-0">
          <TrophyVisual trophyUrl={trophyUrl} />
        </div>
      </section>

      {/* Nickname & Create/Join Cards */}
      <section
        className="animate-rise mt-4 rounded-3xl border border-white/85 bg-white/92 p-4 shadow-md backdrop-blur-md sm:mt-6 sm:p-7"
        style={{ animationDelay: '60ms' }}
      >
        <div className="max-w-md">
          <label
            htmlFor="nickname-input"
            className="block text-sm font-bold text-[#111217]"
          >
            {t.nicknameLabel}
          </label>
          <input
            id="nickname-input"
            type="text"
            maxLength={24}
            value={nameInput}
            onChange={(e) => {
              setNameInput(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={t.nicknamePlaceholder}
            className="mt-2 w-full rounded-2xl border border-[#111217]/15 bg-[#F3F8FE] px-4 py-3 text-base font-semibold sm:text-sm text-[#111217] placeholder:text-[#111217]/40 focus:border-[#EF223C] focus:bg-white focus:outline-hidden focus-visible:ring-4 focus-visible:ring-[#EF223C]/25"
          />
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="animate-board-shake mt-4 rounded-2xl border border-[#EF223C]/30 bg-[#FFF3F4] px-4 py-2.5 text-sm font-semibold text-[#EF223C]"
          >
            {errorMsg}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-5 md:grid-cols-2">
          {/* Create Room */}
          <form
            onSubmit={handleCreate}
            className="flex flex-col justify-between rounded-2xl border border-[#EF223C]/25 bg-[#FFF6F7] p-5"
          >
            <div>
              <div className="flex items-center gap-2 text-lg font-extrabold text-[#111217]">
                <PlusCircle className="h-5 w-5 text-[#EF223C]" />
                <h2>{t.createRoomTitle}</h2>
              </div>
              <p className="mt-1.5 text-sm text-[#111217]/75">
                {t.createRoomDesc}
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting !== null}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#FF354F] to-[#EF223C] px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition-transform hover:scale-[1.01] disabled:opacity-50 cursor-pointer"
            >
              <span>{submitting === 'create' ? t.reconnecting : t.createRoomBtn}</span>
              {submitting === 'create' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
            </button>
          </form>

          {/* Join Room */}
          <form
            onSubmit={handleJoin}
            className="flex flex-col justify-between rounded-2xl border border-[#111217]/12 bg-[#F3F8FE] p-5"
          >
            <div>
              <div className="flex items-center gap-2 text-lg font-extrabold text-[#111217]">
                <Users className="h-5 w-5 text-[#0B66FF]" />
                <h2>{t.joinRoomTitle}</h2>
              </div>
              <p className="mt-1.5 text-sm text-[#111217]/75">
                {t.joinRoomDesc}
              </p>
              <input
                type="text"
                maxLength={6}
                value={roomCodeInput}
                onChange={(e) => {
                  setRoomCodeInput(e.target.value.toUpperCase());
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={t.roomCodePlaceholder}
                className="mt-3 w-full rounded-2xl border border-[#111217]/15 bg-white px-4 py-3 font-mono text-base font-bold uppercase tracking-widest text-[#111217] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-[#111217]/40 focus:border-[#0B66FF] focus:outline-hidden focus-visible:ring-4 focus-visible:ring-[#0B66FF]/25"
              />
            </div>

            <button
              type="submit"
              disabled={submitting !== null}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111217] px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[#0B66FF] disabled:opacity-50 cursor-pointer"
            >
              <span>{submitting === 'join' ? t.reconnecting : t.joinRoomBtn}</span>
              {submitting === 'join' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </section>

      {/* Games Catalog Preview */}
      <section className="animate-rise mt-7" style={{ animationDelay: '120ms' }}>
        <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B66FF] to-[#1D82FF] px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm">
          <span>{t.gamesIncluded}</span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 sm:gap-4">
          <div className="flex items-start gap-3 rounded-2xl border border-white/85 bg-white/92 p-4 shadow-sm backdrop-blur-md sm:block sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF4DB] text-[#9A5B00]">
              <Palette className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="sm:mt-3 text-base font-extrabold text-[#111217]">{t.drawName}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#111217]/70">{t.drawShort}</p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-white/85 bg-white/92 p-4 shadow-sm backdrop-blur-md sm:block sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EF223C] text-white">
              <Grid3X3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="sm:mt-3 text-base font-extrabold text-[#111217]">{t.caroName}</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#111217]/70">{t.caroShort}</p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-white/85 bg-white/92 p-4 shadow-sm backdrop-blur-md sm:block sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#111217] text-white">
              <Eye className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="sm:mt-3 text-base font-extrabold text-[#111217]">
              {t.quickEyesName}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#111217]/70">
              {t.quickEyesShort}
            </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-white/85 bg-white/92 p-4 shadow-sm backdrop-blur-md sm:block sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F1FC] text-[#0B66FF]">
              <Plane className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="sm:mt-3 text-base font-extrabold text-[#111217]">
              {t.planeShooterName}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#111217]/70">
              {t.planeShooterShort}
            </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-white/85 bg-white/92 p-4 shadow-sm backdrop-blur-md sm:block sm:p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F8EF] text-[#16834A]">
              <Square className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="sm:mt-3 text-base font-extrabold text-[#111217]">
                {t.dotsName}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#111217]/70">
                {t.dotsShort}
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};
