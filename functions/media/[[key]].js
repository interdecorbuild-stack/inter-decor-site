
const MEDIA_TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm"
};

function notFound() {
  return new Response("Not found", {
    status: 404
  });
}

function mediaHeaders(object, extension) {
  const headers = new Headers();

  object.writeHttpMetadata(headers);

  headers.set(
    "content-type",
    MEDIA_TYPES[extension]
  );

  headers.set(
    "etag",
    object.httpEtag
  );

  headers.set(
    "cache-control",
    "public, max-age=31536000, immutable"
  );

  headers.set(
    "x-content-type-options",
    "nosniff"
  );

  headers.set(
    "accept-ranges",
    "bytes"
  );

  return headers;
}

function parseRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(
    value.trim()
  );

  if(!match || size === 0) {
    return null;
  }

  const first = match[1];
  const last = match[2];

  if(!first && !last) {
    return null;
  }

  let start;
  let end;

  if(!first) {
    const suffix = Number(last);

    if(!Number.isSafeInteger(suffix) ||
       suffix <= 0) {
      return null;
    }

    start = Math.max(0, size - suffix);
    end = size - 1;

  } else {

    start = Number(first);

    end = last
      ? Number(last)
      : size - 1;

    if(!Number.isSafeInteger(start) ||
       !Number.isSafeInteger(end) ||
       start >= size ||
       end < start) {
      return null;
    }

    end = Math.min(end, size - 1);
  }

  return {
    start,
    end,
    length: end - start + 1
  };
}

export async function onRequest({
  request,
  env,
  params
}) {

  if(!env.IMAGES) {
    return new Response(
      "Media storage unavailable",
      {status:503}
    );
  }

  if(!["GET","HEAD"].includes(request.method)) {
    return new Response(
      "Method not allowed",
      {
        status:405,
        headers:{
          "allow":"GET, HEAD"
        }
      }
    );
  }

  const key = Array.isArray(params.key)
    ? params.key.join("/")
    : String(params.key || "");

  // Разрешаваме само публични медийни файлове.

  const match =
    /^(projects|media)\/[a-f0-9-]+\.(jpg|png|webp|avif|mp4|webm)$/i
      .exec(key);

  if(!match) {
    return notFound();
  }

  const extension = match[2].toLowerCase();

  try {

    const metadata = await env.IMAGES.head(key);

    if(!metadata) {
      return notFound();
    }

    const headers = mediaHeaders(
      metadata,
      extension
    );

    const size = metadata.size;

    const ifNoneMatch = request.headers.get(
      "If-None-Match"
    );

    if(ifNoneMatch) {
      const tags = ifNoneMatch
        .split(",")
        .map(tag => tag.trim().replace(/^W\//,""));

      if(tags.includes("*") ||
         tags.includes(metadata.httpEtag)) {

        return new Response(null,{
          status:304,
          headers
        });
      }
    }

    // HEAD: информация без изтегляне на файла.

    if(request.method === "HEAD") {
      headers.set(
        "content-length",
        String(size)
      );

      return new Response(null,{
        status:200,
        headers
      });
    }

    // Частично зареждане на видео и други медии.

    let rangeHeader = request.headers.get("Range");

    const ifRange = request.headers.get("If-Range");

    if(ifRange && ifRange !== metadata.httpEtag) {
      rangeHeader = null;
    }

    if(rangeHeader) {

      const range = parseRange(
        rangeHeader,
        size
      );

      if(!range) {
        headers.set(
          "content-range",
          `bytes */${size}`
        );

        return new Response(null,{
          status:416,
          headers
        });
      }

      const object = await env.IMAGES.get(
        key,
        {
          range:{
            offset:range.start,
            length:range.length
          }
        }
      );

      if(!object) {
        return notFound();
      }

      headers.set(
        "content-range",
        `bytes ${range.start}-${range.end}/${size}`
      );

      headers.set(
        "content-length",
        String(range.length)
      );

      return new Response(object.body,{
        status:206,
        headers
      });
    }

    // Стандартно зареждане на целия файл.

    const object = await env.IMAGES.get(key);

    if(!object) {
      return notFound();
    }

    headers.set(
      "content-length",
      String(object.size)
    );

    return new Response(object.body,{
      status:200,
      headers
    });

  } catch(error) {

    console.error(
      "INTER DECOR MEDIA:",
      error
    );

    return new Response(
      "Media unavailable",
      {
        status:500,
        headers:{
          "cache-control":"no-store"
        }
      }
    );
  }
}
