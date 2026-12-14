import React from "react";
import { Stack, Typography } from "@mui/material";

export default function DetailRow({ label, value }) {
  return (
    <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1.5, py: 0.4, minWidth: 0 }}>
      <Typography sx={{ fontSize: 12, color: "text.secondary", flexShrink: 0 }}>{label}</Typography>
      <Typography
        sx={{
          fontSize: 12,
          fontWeight: 600,
          minWidth: 0,
          overflowWrap: "anywhere",
          textAlign: "right",
        }}
      >
        {value}
      </Typography>
    </Stack>
  );
}
