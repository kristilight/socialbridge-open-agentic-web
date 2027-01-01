type Profile = Readonly<{model:string;router:string;endpoint:string;origin:string}>;
export const bundled:Profile;
export const freeCloud:Profile;
export function loopbackModel(name:string,port?:number):Profile;
export function checkLocalModel(name:string,send?:typeof fetch):Promise<Profile>;
