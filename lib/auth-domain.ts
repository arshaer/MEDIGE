// Both hosts are pinned at build time. Never use an incoming header to choose the RP.
export const rpID=process.env.NEXT_PUBLIC_VERCEL_ENV==="production"?"medige.vercel.app":"medige-git-ui-home-workspace-preview-arsha-ershadi.vercel.app";
export const site="https://"+rpID;
