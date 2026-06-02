import { useEffect, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { faker } from "@faker-js/faker";

export function useChatIdentity() {
  const [userId, setUserId] = useState(null);
  const [userName, setUserName] = useState("");

  useEffect(() => {
    let id = localStorage.getItem("userId");
    if (!id) {
      id = uuidv4();
      localStorage.setItem("userId", id);
    }
    setUserId(id);

    let name = localStorage.getItem("userName");
    if (!name) {
      name = faker.person.firstName();
      localStorage.setItem("userName", name);
    }
    setUserName(name);
  }, []);

  const updateUserName = (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    localStorage.setItem("userName", trimmed);
    setUserName(trimmed);
  };

  return { userId, userName, updateUserName };
}
