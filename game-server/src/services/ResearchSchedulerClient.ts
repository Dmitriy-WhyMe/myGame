import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';

export type ResearchQueueJob = { profileId: number; dueAt: number };
export type ResearchClaim = ResearchQueueJob & { token: string };
export type ResearchClaims = { jobs: ResearchClaim[]; nextDueAt: number | null };
export const RESEARCH_SERVICE_DEFAULT_URL = 'http://127.0.0.1:8084';

function key(): string {
	const explicit = process.env.RESEARCH_SERVICE_KEY?.trim();
	if (explicit) {
		if (!/^[a-f0-9]{64}$/.test(explicit)) throw Error('Invalid RESEARCH_SERVICE_KEY');
		return explicit;
	}
	const file = process.env.RESEARCH_KEY_FILE || path.resolve(__dirname,'../../../services/saves/research.key');
	try { return read(); } catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}
	function read() {
		const value = fs.readFileSync(file,'utf8').trim();
		if (!/^[a-f0-9]{64}$/.test(value)) throw Error('Invalid research key file');
		return value;
	}
	fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
	const temporary = file + '.' + randomBytes(8).toString('hex') + '.tmp';
	try {
		fs.writeFileSync(temporary,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
		try { fs.linkSync(temporary,file); }
		catch(error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
	} finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
	return read();
}

export class ResearchSchedulerClient {
	private async request(route: string, method: 'GET'|'POST'|'PUT', body?: unknown, allowStale=false): Promise<Response> {
		const url = new URL(process.env.RESEARCH_SERVICE_URL || RESEARCH_SERVICE_DEFAULT_URL);
		if (url.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) throw Error('Research service must be on loopback');
		url.pathname=route; url.search=''; url.hash='';
		const response=await fetch(url,{method,headers:{'x-research-key':key(),'Content-Type':'application/json'},
			body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(3000)});
		if (!response.ok && !(allowStale && response.status===409)) throw Error('Research scheduler HTTP '+response.status);
		return response;
	}
	async health(): Promise<void> { await this.request('/health','GET'); }
	async reconcile(jobs: ResearchQueueJob[]): Promise<void> { await this.request('/reconcile','POST',{jobs}); }
	async upsert(profileId:number,dueAt:number|null): Promise<void> { await this.request('/jobs/'+profileId,'PUT',{dueAt}); }
	async claim(limit:number): Promise<ResearchClaims> {
		const payload:unknown=await (await this.request('/claim','POST',{limit})).json();
		const data=payload as ResearchClaims;
		if (!data || !Array.isArray(data.jobs) || data.jobs.length>limit ||
			data.jobs.some(job=>!Number.isSafeInteger(job?.profileId)||job.profileId<=0||
				!Number.isSafeInteger(job.dueAt)||job.dueAt<0||typeof job.token!=='string'||!job.token) ||
			(data.nextDueAt!==null && (!Number.isSafeInteger(data.nextDueAt)||data.nextDueAt<0))) throw Error('Invalid scheduler claim');
		return data;
	}
	async ack(job:ResearchClaim,dueAt:number|null): Promise<boolean> {
		return (await this.request('/jobs/'+job.profileId+'/ack','POST',{token:job.token,dueAt},true)).status!==409;
	}
}
