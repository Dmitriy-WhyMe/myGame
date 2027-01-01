import { ResearchSchedulerClient, type ResearchQueueJob } from './ResearchSchedulerClient';

type Hooks = {
	reconcile: () => ResearchQueueJob[];
	dueAt: (profileId:number, urgent:boolean) => number|null;
	process: (profileId:number) => number|null;
};
const CLAIM_LIMIT = 16;
const IDLE_POLL_MS = 1000;
const RETRY_MS = 5000;

/** Rust owns due ordering and leases. Node publishes intents after authoritative saves. */
export class ResearchSchedulerBridge {
	private readonly client = new ResearchSchedulerClient();
	private readonly pending = new Map<number,boolean>();
	private timer?: NodeJS.Timeout;
	private running=false;
	private started=false;
	private connected=false;
	private generation=0;

	constructor(private readonly hooks:Hooks) {}
	get available():boolean { return this.started&&this.connected; }

	start(): void {
		if (this.started) return;
		this.started=true; this.generation++;
		this.arm(0);
	}
	stop(): void {
		this.started=false; this.connected=false; this.generation++;
		if (this.timer) clearTimeout(this.timer);
		this.timer=undefined;
	}
	notify(profileId:number,urgent=false): void {
		this.pending.set(profileId, urgent || this.pending.get(profileId)===true);
		if (this.started && !this.running && this.connected) this.arm(0);
	}
	private arm(delay:number): void {
		if (!this.started) return;
		if (this.timer) clearTimeout(this.timer);
		this.timer=setTimeout(()=>{this.timer=undefined;void this.pump();},delay);
		this.timer.unref();
	}
	private async pump(): Promise<void> {
		if (!this.started || this.running) return;
		this.running=true;
		const generation=this.generation;
		const active=()=>this.started&&this.generation===generation;
		let delay=IDLE_POLL_MS;
		try {
			if (!this.connected) {
				// Don't reread profile storage while Rust is unavailable.
				await this.client.health();
				if (!active()) return;
				await this.client.reconcile(this.hooks.reconcile());
				if (!active()) return;
				this.connected=true;
			}
			// Remove only the intents claimed by this local iteration; notifications
			// during HTTP await are retained, and any failure triggers full reconcile.
			for (const profileId of [...this.pending.keys()].slice(0,128)) {
				if (!active()) return;
				const pending=this.pending.get(profileId);
				if (pending===undefined) continue;
				const urgent=pending;
				this.pending.delete(profileId);
				await this.client.upsert(profileId,this.hooks.dueAt(profileId,urgent));
			}
			if (!active()) return;
			const result=await this.client.claim(CLAIM_LIMIT);
			if (!active()) return;
			const processed=result.jobs.map(job=>{
				let next:number|null;
				try {
					next=this.hooks.process(job.profileId);
				} catch(error) {
					console.error('Research job failed',job.profileId,error);
					next=Date.now()+30000;
				}
				return {job,next};
			});
			// State mutation and persistence are synchronous and not interleaved
			// with awaits. ACKs can run concurrently; stale lease ACKs are harmless.
			await Promise.all(processed.map(({job,next})=>this.client.ack(job,next)));
			delay=this.pending.size>0 || result.jobs.length===CLAIM_LIMIT?0:
				result.nextDueAt===null?IDLE_POLL_MS:Math.min(IDLE_POLL_MS,Math.max(20,result.nextDueAt-Date.now()));
		} catch(error) {
			if (active()) {
				if (this.connected) console.warn('Research scheduler unavailable; saved jobs retained for reconciliation.');
				this.connected=false;
				delay=RETRY_MS;
			}
		} finally {
			this.running=false;
			if (active()) this.arm(delay);
			else if (this.started) this.arm(0);
		}
	}
}
