import { afterEach, describe, expect, it, vi } from "vitest";
import { getDataCenterSnapshot, buildProviderConnectionStatus, buildModelInputRows } from "./summary";
import { hasIntroCompleted, markIntroCompleted } from "@/lib/intro/storage";
import { getBracketById, getLeaderboard, saveDemoBracket } from "@/lib/leaderboard/store";

const fake = vi.hoisted(() => ({
  scores: vi.fn(), results: vi.fn(), mode: vi.fn(), list: vi.fn(), save: vi.fn(),
}));
vi.mock("@/lib/live/service", () => ({getLiveScores: fake.scores}));
vi.mock("@/lib/calibration/server", () => ({getCalibrationSource: fake.results}));
vi.mock("@/lib/data", async (original) => ({
  ...await original<typeof import("@/lib/data")>(),
  getProviderMode: fake.mode,
}));
vi.mock("@/lib/repositories", () => ({
  leaderboardRepository: {list: fake.list, saveDemoBracket: fake.save},
}));
afterEach(() => {vi.unstubAllEnvs(); vi.clearAllMocks()});

describe("data center source boundaries", () => {
  it("does not mistake a key for a connected provider", () => {
    expect(buildProviderConnectionStatus({LIVE_DATA_PROVIDER:"other",FOOTBALL_DATA_API_KEY:"fixture"}))
      .toMatchObject({selectedProvider:"unknown",liveProviderAvailable:false});
    expect(buildProviderConnectionStatus({LIVE_DATA_PROVIDER:"football-data"}).footballDataConnected).toBe(false);
    expect(buildModelInputRows(new Map(),"fallback")[0]).toMatchObject({modelVersion:"fallback",attack:expect.stringMatching(/^\d+\.\d{2}$/)});
  });
  it("separates live, pending, and unresolved results", async () => {
    vi.stubEnv("LIVE_DATA_PROVIDER","football-data");
    vi.stubEnv("FOOTBALL_DATA_API_KEY","fixture");
    fake.mode.mockReturnValue("LIVE_PROVIDER_MODE");
    const match={homeName:"A",awayName:"B",utcDate:"2026-06-11T14:00:00Z",status:"FINISHED",stage:"GROUP_STAGE"};
    fake.scores.mockResolvedValue({status:"available",fetchedAt:match.utcDate,matches:[
      {...match,id:"a",homeScore:0,awayScore:1},
      {...match,id:"b",stage:null,homeScore:null,awayScore:null,status:"SCHEDULED"},
      {...match,id:"c",homeScore:1,awayScore:null,status:"IN_PLAY"},
    ]});
    fake.results.mockResolvedValue({isLive:true,matches:["win","draw","loss"].map(actual=>({
      actual,homeTeamId:"mexico",awayTeamId:"canada",kickoff:match.utcDate,predicted:{win:.5,draw:.3,loss:.2}
    }))});
    const state=await getDataCenterSnapshot();
    expect(state.liveEmptyReason).toBeNull();
    expect(state.liveResults.map(r=>r.score)).toEqual(["0-1","Not available","Not available"]);
    expect(state.liveResults[1].stage).toBe("Not provided");
    expect(state.fixtureFreshness.liveProviderRowCount).toBe(3);
    expect(state.statusItems.find(s=>s.label==="football-data connection")?.value).toBe("Connected");
    expect(state.calibrationEvidence.map(r=>r.actual)).toEqual(["Home win","Draw","Away win"]);
    expect(state.calibrationEvidence[0].sourceKind).toBe("live");
    expect(state.simulations.some(r=>r.tags.includes("Favorite"))).toBe(true);
    expect(state.fixtures.length).toBeGreaterThan(0);
    expect(state.predictions.length).toBeGreaterThan(0);
    expect(state.teams.length).toBe(state.modelInputs.length);
  },30000);
  it("distinguishes empty live windows, explicit downtime and missing data",async()=>{
    vi.stubEnv("LIVE_DATA_PROVIDER","none");
    fake.results.mockResolvedValue({isLive:false,matches:[]});
    fake.mode.mockReturnValue("OFFLINE_DATASET_MODE");
    fake.scores.mockResolvedValue({status:"unavailable",matches:[],reason:"Offline fixture",fetchedAt:null});
    const offline=await getDataCenterSnapshot();
    expect(offline.liveEmptyReason).toBe("Offline fixture");
    expect(offline.liveResults).toEqual([]);
    expect(offline.statusItems[1].sourceKind).toBe("offline");
    expect(offline.statusItems[4].value).toBe("Not available");
    fake.mode.mockReturnValue("SAMPLE_DATA_MODE");
    fake.scores.mockResolvedValue({status:"unavailable",fetchedAt:"bad timestamp"});
    const missing=await getDataCenterSnapshot();
    expect(missing.statusItems[4].value).toBe("bad timestamp");
    expect(missing.liveEmptyReason).toMatch(/No live provider/);
    fake.scores.mockResolvedValue({status:"available",matches:[]});
    expect((await getDataCenterSnapshot()).liveEmptyReason).toMatch(/no matches/);
  },30000);
});
it("keeps intro navigation usable in privacy mode",()=>{
  expect(hasIntroCompleted()).toBe(false);
  markIntroCompleted();
  const memory=new Map<string,string>();
  const storage={getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v)} as unknown as Storage;
  expect(hasIntroCompleted(storage)).toBe(false);
  markIntroCompleted(storage);
  expect(hasIntroCompleted(storage)).toBe(true);
  const denied=()=>{throw new Error("storage unavailable")};
  const blocked={getItem:denied,setItem:denied} as unknown as Storage;
  expect(hasIntroCompleted(blocked)).toBe(false);
  expect(()=>markIntroCompleted(blocked)).not.toThrow();
});
it("finds exact saved brackets and returns null for unknown IDs",async()=>{
  const entry={id:"sample",name:"Fixture",championTeamId:"mexico"};
  fake.list.mockResolvedValue([entry]);
  fake.save.mockResolvedValue(entry);
  expect(await saveDemoBracket({name:entry.name,championTeamId:entry.championTeamId})).toEqual(entry);
  expect(await getLeaderboard()).toEqual([entry]);
  expect(await getBracketById("sample")).toEqual(entry);
  expect(await getBracketById("missing")).toBeNull();
});
