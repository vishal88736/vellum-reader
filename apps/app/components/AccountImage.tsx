import { Image, type ImageProps } from "react-native";
import { useState, useEffect } from "react";
import { mediaUrl } from "@/lib/account";

export function AccountImage({
  path,
  ...props
}: Omit<ImageProps, "source"> & { path: string }) {
  const [uri, setUri] = useState<string>();
  useEffect(() => {
    let current = true;
    setUri(undefined);
    void mediaUrl(path)
      .then((url) => {
        if (current) setUri(url);
      })
      .catch(() => {
        if (current) setUri(undefined);
      });
    return () => {
      current = false;
    };
  }, [path]);
  return <Image {...props} source={uri ? { uri } : undefined} />;
}
