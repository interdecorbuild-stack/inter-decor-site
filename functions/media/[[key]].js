
export async function onRequest({request,env,params}) {
  const key=Array.isArray(params.key)
    ? params.key.join("/")
    : String(params.key||"");

  if(!/^projects\/[a-f0-9-]+\.(jpg|png|webp|avif)$/i.test(key)) {
    return new Response("Not found",{status:404});
  }

  const object=await env.IMAGES.get(key);

  if(!object) return new Response("Not found",{status:404});

  const headers=new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag",object.httpEtag);
  headers.set("cache-control","public, max-age=31536000, immutable");
  headers.set("x-content-type-options","nosniff");

  return new Response(object.body,{headers});
}
