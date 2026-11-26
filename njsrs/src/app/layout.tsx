import type { Metadata } from "next";
import { Ubuntu, Ubuntu_Condensed } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";

const ubuntu = Ubuntu({
	weight: ["300", "400", "500", "700"],
	variable: "--font-ubuntu",
	subsets: ["latin"],
});

const ubuntuCondensed = Ubuntu_Condensed({
	weight: "400",
	variable: "--font-ubuntu-condensed",
	subsets: ["latin"],
});

export const metadata: Metadata = {
	metadataBase: new URL("https://njsrs.org"),
	applicationName: "NJSRS",
	creator: "New Jersey Science Research Symposium",
	keywords: [
		"student science competition",
		"high school research symposium",
		"science fair judging",
		"student research feedback",
		"STEM research competition",
	],
	title: {
		default: "NJSRS | High School Research Symposium",
		template: "%s | NJSRS",
	},
	description:
		"NJSRS is a student-led national network of high school research symposia where students present original work and receive feedback from scientists.",
	alternates: {
		canonical: "/",
	},
	openGraph: {
		type: "website",
		url: "https://njsrs.org",
		siteName: "NJSRS",
		title: "NJSRS | High School Research Symposium",
		description:
			"A student-led research symposium where high school students present original work and receive feedback from scientists and engineers.",
		images: [
			{
				url: "/images/display/optimized/1.jpg",
				width: 4032,
				height: 3024,
				alt: "A student presenting research at an NJSRS symposium",
			},
		],
	},
	twitter: {
		card: "summary_large_image",
		title: "NJSRS | High School Research Symposium",
		description:
			"A student-led research symposium where high school students present original work and receive feedback from scientists and engineers.",
		images: ["/images/display/optimized/1.jpg"],
	},
	robots: {
		index: true,
		follow: true,
		googleBot: {
			index: true,
			follow: true,
			"max-image-preview": "large",
			"max-snippet": -1,
		},
	},
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en">
			<head>
				<link rel="icon" href="/njsrs-icon-only.png" type="image/png" sizes="1024x1024"></link>
			</head>
			<body className={`${ubuntu.variable} ${ubuntuCondensed.variable} antialiased`}>
				<Nav />
				<main className="min-h-screen">{children}</main>
				<Footer />
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{
						__html: JSON.stringify({
							"@context": "https://schema.org",
							"@type": "Organization",
							name: "New Jersey Science Research Symposium",
							alternateName: "NJSRS",
							url: "https://njsrs.org",
							logo: "https://njsrs.org/njsrs-icon-only.png",
							email: "contact@njsrs.org",
				description:
							"A student-led national network of high school research symposia where students present original work and receive feedback from scientists.",
							sameAs: [],
						}),
					}}
				/>
			</body>
		</html>
	);
}
