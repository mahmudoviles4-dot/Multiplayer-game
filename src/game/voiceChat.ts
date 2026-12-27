import { net } from './netClient';

/**
 * Lightweight WebRTC peer-to-peer proximity voice chat manager
 * using the CRAZY LIFE WebSocket server strictly for SDP/ICE signaling.
 */
export class VoiceChatManager {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audios = new Map<string, HTMLAudioElement>();
  private enabled = false;

  isEnabled(): boolean {
    return this.enabled;
  }

  async enable(peerIds: string[]): Promise<boolean> {
    if (this.enabled) return true;
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.enabled = true;
      net.send({ type: 'voice_status', speaking: true });
      for (const pid of peerIds) {
        await this.callPeer(pid);
      }
      return true;
    } catch {
      return false;
    }
  }

  disable() {
    this.enabled = false;
    net.send({ type: 'voice_status', speaking: false });
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    for (const pc of this.peers.values()) pc.close();
    this.peers.clear();
    for (const a of this.audios.values()) {
      a.srcObject = null;
      a.remove();
    }
    this.audios.clear();
  }

  private getOrCreatePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => pc.addTrack(t, this.localStream!));
    }
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        net.send({ type: 'rtc_signal', targetId: peerId, signal: { candidate: ev.candidate } });
      }
    };
    pc.ontrack = (ev) => {
      let el = this.audios.get(peerId);
      if (!el) {
        el = document.createElement('audio');
        el.autoplay = true;
        this.audios.set(peerId, el);
      }
      el.srcObject = ev.streams[0];
    };
    this.peers.set(peerId, pc);
    return pc;
  }

  async callPeer(peerId: string) {
    if (!this.enabled) return;
    const pc = this.getOrCreatePeer(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    net.send({ type: 'rtc_signal', targetId: peerId, signal: { sdp: pc.localDescription } });
  }

  async handleSignal(fromId: string, signal: unknown) {
    const s = signal as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    const pc = this.getOrCreatePeer(fromId);
    if (s.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(s.sdp));
      if (s.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        net.send({ type: 'rtc_signal', targetId: fromId, signal: { sdp: pc.localDescription } });
      }
    } else if (s.candidate) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(s.candidate));
      } catch {
        // ignore stale ICE
      }
    }
  }

  updateProximityVolumes(selfPos: { x: number; z: number }, others: Array<{ id: string; x: number; z: number }>) {
    for (const o of others) {
      const el = this.audios.get(o.id);
      if (!el) continue;
      const d = Math.hypot(o.x - selfPos.x, o.z - selfPos.z);
      el.volume = Math.max(0, Math.min(1, 1 - d / 42));
    }
  }

  removePeer(peerId: string) {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const el = this.audios.get(peerId);
    if (el) {
      el.srcObject = null;
      el.remove();
      this.audios.delete(peerId);
    }
  }
}

export const voiceChat = new VoiceChatManager();
