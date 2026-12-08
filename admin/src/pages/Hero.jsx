import React from "react";
import { useUser } from "@clerk/clerk-react";
import { useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { heroStyles } from "../assets/dummyStyles";
import logoImg from "../assets/logo.png";

const Hero = () => {
  const { isLoaded, isSignedIn, user } = useUser();
  const navigate = useNavigate();

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        Loading...
      </div>
    );
  }

  const userName =
    user?.fullName ||
    user?.firstName ||
    user?.username ||
    "User";

  const role = user?.publicMetadata?.role || "patient";
  const isDoctor = role === "doctor";
  const isAdmin = role === "admin";

  const infoCards = [
    {
      title: "Secure Access",
      description: "Role-based login with protected medical data.",
    },
    {
      title: "Real-time Management",
      description: "Monitor hospital activity and patient flow.",
    },
    {
      title: "Medical Dashboard",
      description: "Clean, fast, and doctor-friendly interface.",
    },
  ];

  return (
    <div className={heroStyles.container}>
      <Navbar />

      <main className={heroStyles.mainContainer}>
        <section className={heroStyles.section}>
          <div className={heroStyles.decorativeBg.container}>
            <div className={heroStyles.decorativeBg.blurBackground}>
              <div className={heroStyles.decorativeBg.blurShape}></div>
            </div>

            <div className={heroStyles.contentBox}>
              <div className={heroStyles.logoContainer}>
                <img
                  src={logoImg}
                  alt="MediCare Logo"
                  className={heroStyles.logo}
                />
              </div>

              <h1 className={heroStyles.heading}>
                {!isSignedIn
                  ? "WELCOME TO MEDICARE"
                  : isAdmin
                    ? "WELCOME TO MEDICARE ADMIN PANEL"
                    : isDoctor
                      ? `Welcome, Dr. ${userName}`
                      : `Welcome, ${userName}`}
              </h1>

              <p className={heroStyles.description}>
                {!isSignedIn
                  ? "Sign in to access your personalized healthcare dashboard."
                  : isAdmin
                    ? "Manage hospital operations, doctors, staff, patient records, and system settings from a centralized control panel."
                    : isDoctor
                      ? "Access patient records, manage appointments, and review medical reports securely."
                      : "Book appointments, view appointment details, and access your healthcare information securely."}
              </p>

              {isSignedIn && (
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => navigate("/h")}
                    className="rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white transition hover:bg-emerald-700"
                  >
                    {isAdmin ? "Open Admin Dashboard" : "Open Dashboard"}
                  </button>
                </div>
              )}

              <div className={heroStyles.infoCards.container}>
                {infoCards.map((card) => (
                  <div
                    key={card.title}
                    className={heroStyles.infoCards.card}
                  >
                    <h2 className={heroStyles.infoCards.cardTitle}>
                      {card.title}
                    </h2>

                    <p className={heroStyles.infoCards.cardText}>
                      {card.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Hero;