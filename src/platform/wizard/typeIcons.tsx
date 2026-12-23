import type { ReactNode } from "react";
import {
  Shirt,
  Droplet,
  Smartphone,
  Apple,
  Lamp,
  Gem,
  Dumbbell,
  BookOpen,
  ToyBrick,
  Store as StoreIcon,
} from "lucide-react";
import type { BusinessType } from "@/types/store";

export const typeIcon: Record<BusinessType, ReactNode> = {
  fashion: <Shirt />,
  "perfume-beauty": <Droplet />,
  electronics: <Smartphone />,
  "food-grocery": <Apple />,
  "home-decor": <Lamp />,
  jewelry: <Gem />,
  sports: <Dumbbell />,
  "books-stationery": <BookOpen />,
  "kids-toys": <ToyBrick />,
  general: <StoreIcon />,
};
