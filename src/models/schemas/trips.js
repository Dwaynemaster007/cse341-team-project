
import mongoose from 'mongoose';

const tripSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        name: {
            type: String,
            required: true,
            trim: true
        },
        description: {
            type: String,
            required: true
        },
        region: {
            type: String,
            required: true,
            enum: ['central', 'northern', 'kansai', 'hokkaido']
        },
        startStation: {
            type: String,
            required: true
        },
        endStation: {
            type: String,
            required: true
        },
        duration: {
            type: String,
            required: true
        },
        distance: {
            type: Number,
            required: true,
            min: 0
        },
        highlights: {
            type: [String],
            required: true
        },
        bestSeason: {
            type: String,
            required: true,
            enum: ['spring', 'summer', 'autumn', 'winter']
        },
        operatingMonths: {
            type: [Number],
            required: true,
            validate: {
                validator: (months) =>
                    months.every(
                        (month) =>
                            Number.isInteger(month) &&
                            month >= 1 &&
                            month <= 12
                    ),
                message: 'Operating months must be integers between 1 and 12'
            }
        },
        imageUrl: {
            type: String,
            required: true
        }
    },
    {
        timestamps: true
    }
);

export default mongoose.model('Trip', tripSchema);
