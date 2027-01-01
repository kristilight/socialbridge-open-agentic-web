import {bundled,loopbackModel} from "../../scripts/model-profile.mjs";

const selected=import.meta.env.DEV && import.meta.env.MODE==="local-ai"
  ? import.meta.env.VITE_SB_LOCAL_MODEL : undefined;
export const localProfile=selected ? loopbackModel(selected) : bundled;
export const localOptions={router:localProfile.router,model:localProfile.model,byokKey:"local-only"};
