
import { useEffect, useState } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";

const heroImages = [
    "/images/hero-1.png"
];

const openingTime = "09:00"; 
const closingTime = "20:00"; 

function Hero() {
    const [isManuallyClosed, setIsManuallyClosed] = useState(false);
    const [currentTime, setCurrentTime] = useState(new Date());
    const [currentImage, setCurrentImage] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setCurrentImage((prev) => (prev + 1) % heroImages.length);
        }, 3000);

        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const interval = setInterval(() => {
            setCurrentTime(new Date());
        }, 60000);

        return () => clearInterval(interval);
    }, []);

    const currentHour = currentTime.getHours() * 60 + currentTime.getMinutes();

    const [openHour, openMinute] = openingTime.split(":").map(Number);
    const [closeHour, closeMinute] = closingTime.split(":").map(Number);

    const isWithinOperatingHours =
        currentHour >= openHour * 60 + openMinute &&
        currentHour < closeHour * 60 + closeMinute;

    const isOpen = !isManuallyClosed && isWithinOperatingHours;

    return (
        <>
            <section className="hero">
                <div className="hero-content">
                    <h1 className="hero-title">
                        <span className="hero-title-name">NanaKoe</span>
                        <span className="hero-title-category">Cafe</span>
                    </h1>

                    <p className="hero-description">
                        Browse our menu, order straight from your table, and we'll take care of the rest.
                    </p>

                    <div>
                        <div className="hero-buttons">
                            <a href="/menu" className="hero-button primary">
                                <span>Order Now</span>
                                <span className="button-icon">
                                    <ArrowUpRight size={19} />
                                </span>
                            </a>

                            <a href="/assistant" className="hero-button secondary">
                                <Sparkles size={19} />
                                <span>Ask the assistant</span>
                            </a>
                        </div>
                    </div>
                </div>

                <div className="hero-visual">
                    <div className="hero-image">
                        <img
                            src={heroImages[currentImage]}
                            alt="Pilihan produk NanaKoe"
                        />
                    </div>

                    <div className="hero-indicators">
                        {heroImages.map((image, index) => (
                            <button
                                key={image}
                                className={currentImage === index ? "active" : ""}
                                onClick={() => setCurrentImage(index)}
                                aria-label={`Gambar ${index + 1}`}
                            />
                        ))}
                    </div>
                </div>
            </section>

            <section className={`cafe-status ${isOpen ? "open" : "closed"}`}>
                <div className="store-status">
                    {isOpen ? (
                        <>
                            <span className="store-status-title">OPEN</span>
                            <span className="store-status-hours">
                                {openingTime} - {closingTime} WIB
                            </span>
                        </>
                    ) : (
                        <span className="store-status-title">CURRENTLY CLOSED</span>
                    )}
                </div>

                <div className="cafe-status-address">
                    <p>Ruko Puri Indah Ketintang SOHO 12, 
                        <br></br>Jl. Ketintang Madya 144, Surabaya</p>
                </div>
            </section>
        </>
    );
}

export default Hero;
